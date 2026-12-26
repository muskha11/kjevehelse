import "server-only";

import { revalidateTag } from "next/cache";

import { env } from "@/env";
import type { ArticleStatus } from "@/generated/prisma/enums";
import { parseDoc } from "@/lib/editor/schema";
import {
  ACTIONS_NEEDING_MESSAGE,
  nextStatus,
  type ReviewAction,
  type WorkflowState,
} from "@/lib/workflow";

import { NotFoundError } from "../api";
import { audit } from "../audit";
import { isStaff, type SessionUser } from "../auth/session";
import { TAGS } from "../cache-tags";
import { db } from "../db";
import { log } from "../log";
import { emails } from "../mail/messages";
import { sendEmailInBackground } from "../mail/send";
import { notify, notifyAdmins } from "../notifications";
import { authorize, can } from "../policy";
import { indexArticle, unindexArticle } from "../search/indexing";
import { assertComplete } from "./drafts";
import { publishApproved, publishApprovedIn } from "./publish";

export class ReviewError extends Error {
  constructor(readonly code: "notAllowed" | "messageRequired" | "scheduleInvalid" | "conflict") {
    super(code);
  }
}

export const COMMENT_MAX = 4000;
const MAX_SCHEDULE_DAYS = 365;

export function workflowState(a: {
  status: ArticleStatus;
  publishedRevisionId: string | null;
  draftRevision: { lockedAt: Date | null } | null;
  scheduledAt: Date | null;
}): WorkflowState {
  return {
    status: a.status,
    hasPublished: a.publishedRevisionId !== null,
    hasDraft: Boolean(a.draftRevision?.lockedAt),
    scheduled: a.scheduledAt !== null,
  };
}

function revalidateArticles() {
  revalidateTag(TAGS.articles, { expire: 0 });
  revalidateTag(TAGS.taxonomy, { expire: 0 });
}

type Options = { message?: string; scheduledAt?: Date | null; now?: Date };

/** Performs one editorial decision. Every state change is guarded against concurrent edits. */
export async function reviewArticle(
  user: SessionUser,
  articleId: string,
  action: ReviewAction,
  { message = "", scheduledAt = null, now = new Date() }: Options = {},
): Promise<void> {
  authorize(user, {
    action:
      action === "publish" ||
      action === "schedule" ||
      action === "unpublish" ||
      action === "republish"
        ? "article:publish"
        : "article:review",
  });
  const article = await db.article.findUnique({
    where: { id: articleId },
    include: {
      draftRevision: { select: { id: true, lockedAt: true, title: true, version: true } },
      publishedRevision: { select: { title: true, summary: true, content: true } },
      author: { select: { id: true, name: true, email: true, deletedAt: true } },
    },
  });
  if (!article) throw new NotFoundError();
  const next = nextStatus(workflowState(article), action);
  if (!next) throw new ReviewError("notAllowed");
  const text = message.trim().slice(0, COMMENT_MAX);
  if (ACTIONS_NEEDING_MESSAGE.includes(action) && text.length < 5)
    throw new ReviewError("messageRequired");
  if (action === "schedule") {
    const max = now.getTime() + MAX_SCHEDULE_DAYS * 86_400_000;
    if (
      !scheduledAt ||
      scheduledAt.getTime() <= now.getTime() + 60_000 ||
      scheduledAt.getTime() > max
    ) {
      throw new ReviewError("scheduleInvalid");
    }
  }
  const title = article.draftRevision?.title ?? article.publishedRevision?.title ?? "";
  const authorHref = `/dashboard/artikler/${article.id}`;

  if (action === "publish") {
    const done = await publishApproved(db, article.id, user, now);
    if (!done) throw new ReviewError("conflict");
    revalidateArticles();
    await tellAuthor(user, article.author, "articlePublished", title, authorHref, () =>
      emails.articlePublished(article.author.name, title, `${env.APP_URL}/artikler/${done.slug}`),
    );
    return;
  }

  await db.$transaction(async (tx) => {
    const data: Parameters<typeof tx.article.updateMany>[0]["data"] = { status: next };
    if (action === "approve") data.reviewedById = user.id;
    if (action === "schedule") data.scheduledAt = scheduledAt;
    if (action === "unschedule") data.scheduledAt = null;
    if (action === "reject" && article.publishedRevisionId) data.draftRevisionId = null;

    // Optimistic guard: only move from the state we decided on.
    const moved = await tx.article.updateMany({
      where: { id: article.id, status: article.status, updatedAt: article.updatedAt },
      data,
    });
    if (moved.count !== 1) throw new ReviewError("conflict");

    const draftId = article.draftRevision?.id;
    // Sending back for changes, or abandoning review by unpublishing, reopens the draft.
    if (draftId && (action === "requestChanges" || action === "unpublish")) {
      await tx.articleRevision.update({ where: { id: draftId }, data: { lockedAt: null } });
    }
    if (action === "unpublish") await unindexArticle(tx, article.id);
    if (action === "republish" && article.publishedRevision) {
      await indexArticle(tx, article.id, {
        title: article.publishedRevision.title,
        summary: article.publishedRevision.summary,
        content: parseDoc(article.publishedRevision.content),
      });
    }
    if (text) {
      await tx.articleComment.create({
        data: { articleId: article.id, revisionId: draftId ?? null, authorId: user.id, body: text },
      });
    }
    await tx.articleEvent.create({
      data: {
        articleId: article.id,
        actorId: user.id,
        from: article.status,
        to: next,
        revisionId: draftId ?? null,
        message: action === "schedule" ? scheduledAt!.toISOString() : null,
      },
    });
    await audit(
      {
        actor: user,
        action: `article.${action}`,
        targetType: "Article",
        targetId: article.id,
        before: { status: article.status },
        after: { status: next, ...(action === "schedule" && { scheduledAt }) },
      },
      tx,
    );
  });

  if (
    ["unpublish", "republish"].includes(action) ||
    (action === "reject" && article.publishedRevisionId)
  ) {
    revalidateArticles();
  }

  const a = article.author;
  switch (action) {
    case "requestChanges":
      await tellAuthor(user, a, "articleChangesRequested", title, authorHref, () =>
        emails.articleChangesRequested(a.name, title, text, `${env.APP_URL}${authorHref}`),
      );
      break;
    case "reject":
      await tellAuthor(user, a, "articleRejected", title, authorHref, () =>
        emails.articleRejected(a.name, title, text),
      );
      break;
    case "approve":
      await tellAuthor(user, a, "articleApproved", title, authorHref);
      break;
    case "schedule":
      await tellAuthor(user, a, "articleScheduled", title, authorHref);
      break;
    case "unpublish":
      await tellAuthor(user, a, "articleUnpublished", title, authorHref);
      break;
    default:
      break;
  }
}

/**
 * Administrators: publishes the current draft at once, whatever the article's status, without a
 * separate review (docs/DECISIONS.md D39). The checklist still applies. The administrator is
 * recorded as the reviewer. All or nothing: an unpublished article never shows its old version.
 */
export async function publishDirect(user: SessionUser, articleId: string, now = new Date()) {
  authorize(user, { action: "article:publishDirect" });
  const article = await db.article.findUnique({
    where: { id: articleId },
    include: {
      draftRevision: { include: { references: { select: { key: true } } } },
      author: { select: { id: true, name: true, email: true, deletedAt: true } },
    },
  });
  if (!article) throw new NotFoundError();
  const rev = article.draftRevision;
  if (!rev) throw new ReviewError("notAllowed");
  assertComplete(article.categoryId, rev);

  const done = await db.$transaction(async (tx) => {
    // Both guards: neither the article nor the text may have changed since it was checked.
    const locked = await tx.articleRevision.updateMany({
      where: { id: rev.id, updatedAt: rev.updatedAt },
      data: { lockedAt: rev.lockedAt ?? now },
    });
    const moved = await tx.article.updateMany({
      where: { id: article.id, status: article.status, updatedAt: article.updatedAt },
      data: { status: "APPROVED", reviewedById: user.id, scheduledAt: null },
    });
    if (locked.count !== 1 || moved.count !== 1) throw new ReviewError("conflict");
    if (article.status !== "APPROVED") {
      await tx.articleEvent.create({
        data: {
          articleId: article.id,
          actorId: user.id,
          from: article.status,
          to: "APPROVED",
          revisionId: rev.id,
        },
      });
    }
    const published = await publishApprovedIn(tx, article.id, user, now);
    if (!published) throw new ReviewError("conflict");
    return published;
  });

  revalidateArticles();
  await tellAuthor(
    user,
    article.author,
    "articlePublished",
    rev.title,
    `/dashboard/artikler/${article.id}`,
    () =>
      emails.articlePublished(
        article.author.name,
        rev.title,
        `${env.APP_URL}/artikler/${done.slug}`,
      ),
  );
}

async function tellAuthor(
  actor: { id: string },
  author: { id: string; email: string; name: string; deletedAt: Date | null },
  type: string,
  title: string,
  href: string,
  email?: () => Parameters<typeof sendEmailInBackground>[1],
) {
  // Nobody needs a message about their own decision.
  if (author.deletedAt || author.id === actor.id) return;
  await notify(author.id, type, { title }, href);
  if (email) sendEmailInBackground(author.email, email(), type);
}

/** Review thread: the author and staff talk about a submission. */
export async function addReviewComment(user: SessionUser, articleId: string, body: string) {
  const text = body.trim();
  if (text.length < 2 || text.length > COMMENT_MAX) throw new ReviewError("messageRequired");
  const article = await db.article.findUnique({
    where: { id: articleId },
    select: {
      id: true,
      authorId: true,
      status: true,
      draftRevisionId: true,
      draftRevision: { select: { title: true } },
      publishedRevision: { select: { title: true } },
    },
  });
  if (!article || !can(user, { action: "article:read", resource: article }))
    throw new NotFoundError();
  await db.articleComment.create({
    data: { articleId, authorId: user.id, revisionId: article.draftRevisionId, body: text },
  });
  const title = article.draftRevision?.title ?? article.publishedRevision?.title ?? "";
  if (user.id === article.authorId && !isStaff(user)) {
    await notifyAdmins(
      "articleComment",
      { name: user.name, title },
      `/admin/artikler/${articleId}`,
    );
  } else if (user.id !== article.authorId) {
    await notify(
      article.authorId,
      "articleComment",
      { name: user.name, title },
      `/dashboard/artikler/${articleId}`,
    );
  }
  log.debug({ articleId }, "review comment added");
}
