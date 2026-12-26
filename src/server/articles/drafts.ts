import "server-only";

import { randomUUID } from "node:crypto";

import { revalidateTag } from "next/cache";

import type { ArticleRevision } from "@/generated/prisma/client";
import type { ArticleStatus } from "@/generated/prisma/enums";
import { docToPlainText, mediaReferences, wordCount } from "@/lib/editor/analyze";
import { blocksSubmission, submissionChecklist } from "@/lib/editor/checklist";
import { type DocNode, emptyDoc, parseDoc } from "@/lib/editor/schema";
import { slugify } from "@/lib/slug";
import type { DraftInput } from "@/lib/validation/article";
import type { ReferenceInput } from "@/lib/validation/reference";

import { NotFoundError } from "../api";
import { audit } from "../audit";
import { isStaff, type SessionUser } from "../auth/session";
import { TAGS } from "../cache-tags";
import { db } from "../db";
import { notify, notifyAdmins } from "../notifications";
import { authorize, can, ForbiddenError } from "../policy";

/**
 * Authoring: drafts, autosave and submission. Review and publishing are phase 5.
 * The draft revision is the only thing authors write to; a submitted revision is locked.
 */

export class DraftConflictError extends Error {}
export class DraftInvalidError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export async function createDraft(user: SessionUser): Promise<string> {
  authorize(user, { action: "article:create" });
  return db.$transaction(async (tx) => {
    const article = await tx.article.create({
      data: { slug: `utkast-${randomUUID().slice(0, 12)}`, authorId: user.id, status: "DRAFT" },
    });
    const revision = await tx.articleRevision.create({
      data: {
        articleId: article.id,
        version: 1,
        title: "",
        summary: "",
        content: emptyDoc,
        createdById: user.id,
      },
    });
    await tx.article.update({ where: { id: article.id }, data: { draftRevisionId: revision.id } });
    await tx.articleEvent.create({
      data: { articleId: article.id, actorId: user.id, to: "DRAFT" },
    });
    return article.id;
  });
}

async function loadForEdit(user: SessionUser, articleId: string) {
  const article = await db.article.findUnique({
    where: { id: articleId },
    include: { draftRevision: true },
  });
  // Not editable looks the same as missing: no information about other people's drafts.
  if (!article || !can(user, { action: "article:update", resource: article }))
    throw new NotFoundError();
  return article;
}

/**
 * Starts a new draft revision (a copy of the submitted or live one). A published revision stays
 * live until the new one is approved. Staff can also do this while an article is under review:
 * that takes it out of review and keeps the submitted version in the history.
 */
export async function startRevision(user: SessionUser, articleId: string): Promise<void> {
  const article = await loadForEdit(user, articleId);
  if (article.draftRevision && !article.draftRevision.lockedAt) return;
  const sourceId = article.draftRevisionId ?? article.publishedRevisionId;
  if (!sourceId) throw new NotFoundError();
  await copyRevisionAsDraft(user, articleId, sourceId, isUnderReview(article.status));
}

/** Statuses in which a revision is with the reviewers and must not be replaced. */
const UNDER_REVIEW: ArticleStatus[] = ["SUBMITTED", "IN_REVIEW", "APPROVED"];
export const isUnderReview = (status: ArticleStatus) => UNDER_REVIEW.includes(status);

/**
 * Restores an older revision by copying it into a new draft. Nothing is overwritten: an
 * unfinished draft stays in the history and can itself be restored.
 */
export async function restoreRevision(user: SessionUser, articleId: string, revisionId: string) {
  const article = await loadForEdit(user, articleId);
  if (isUnderReview(article.status)) {
    throw new DraftInvalidError("locked");
  }
  await copyRevisionAsDraft(user, articleId, revisionId);
  await audit({
    actor: user,
    action: "article.restoreRevision",
    targetType: "Article",
    targetId: articleId,
    after: { from: revisionId },
  });
}

async function copyRevisionAsDraft(
  user: SessionUser,
  articleId: string,
  sourceId: string,
  reopen = false,
) {
  const source = await db.articleRevision.findFirst({
    where: { id: sourceId, articleId },
    include: { references: true, mediaUsages: true },
  });
  if (!source) throw new NotFoundError();
  const last = await db.articleRevision.aggregate({
    where: { articleId },
    _max: { version: true },
  });
  await db.$transaction(async (tx) => {
    const rev = await tx.articleRevision.create({
      data: {
        articleId,
        version: (last._max.version ?? 0) + 1,
        title: source.title,
        summary: source.summary,
        content: source.content ?? emptyDoc,
        disclosure: source.disclosure,
        wordCount: source.wordCount,
        createdById: user.id,
        references: {
          createMany: { data: source.references.map(({ id: _id, revisionId: _r, ...r }) => r) },
        },
        mediaUsages: {
          createMany: { data: source.mediaUsages.map((u) => ({ mediaId: u.mediaId })) },
        },
      },
    });
    if (!reopen) {
      await tx.article.update({ where: { id: articleId }, data: { draftRevisionId: rev.id } });
      return;
    }
    // Only from a review state: a scheduled article may have gone live in the meantime.
    const before = await tx.article.findUniqueOrThrow({
      where: { id: articleId },
      select: { status: true },
    });
    const moved = await tx.article.updateMany({
      where: { id: articleId, status: { in: UNDER_REVIEW }, draftRevisionId: sourceId },
      data: { draftRevisionId: rev.id, status: "CHANGES_REQUESTED", scheduledAt: null },
    });
    if (moved.count !== 1) throw new DraftConflictError();
    await tx.articleEvent.create({
      data: {
        articleId,
        actorId: user.id,
        from: before.status,
        to: "CHANGES_REQUESTED",
        revisionId: rev.id,
      },
    });
    await audit(
      {
        actor: user,
        action: "article.reopen",
        targetType: "Article",
        targetId: articleId,
        before: { status: before.status },
        after: { status: "CHANGES_REQUESTED", revision: rev.version },
      },
      tx,
    );
  });
}

const nullable = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

function referenceRows(refs: ReferenceInput[]) {
  return refs.map((r) => ({
    key: r.key,
    authors: r.authors,
    title: r.title,
    journal: nullable(r.journal),
    year: r.year ?? null,
    volume: nullable(r.volume),
    issue: nullable(r.issue),
    pages: nullable(r.pages),
    doi: nullable(r.doi),
    pmid: nullable(r.pmid),
    url: nullable(r.url),
  }));
}

async function uniqueSlug(base: string, articleId: string): Promise<string> {
  const root = slugify(base) || "artikkel";
  for (let i = 1; i < 50; i++) {
    const candidate = i === 1 ? root : `${root}-${i}`;
    const taken = await db.article.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!taken || taken.id === articleId) return candidate;
  }
  return `${root}-${randomUUID().slice(0, 6)}`;
}

export async function saveDraft(user: SessionUser, input: DraftInput) {
  const article = await loadForEdit(user, input.articleId);
  const revision = article.draftRevision;
  if (!revision || revision.lockedAt) throw new DraftInvalidError("locked");
  if (revision.updatedAt.toISOString() !== input.expectedUpdatedAt) throw new DraftConflictError();

  let content: DocNode;
  try {
    content = parseDoc(input.content);
  } catch {
    throw new DraftInvalidError("content");
  }

  // Media: must exist, be of the right kind, and belong to the author (staff may use any).
  const refs = mediaReferences(content);
  if (refs.length > 0) {
    const media = await db.media.findMany({
      where: { id: { in: refs.map((r) => r.id) } },
      select: { id: true, kind: true, ownerId: true, status: true },
    });
    const byId = new Map(media.map((m) => [m.id, m]));
    for (const r of refs) {
      const m = byId.get(r.id);
      if (!m || m.kind !== r.kind || ["FAILED", "QUARANTINED"].includes(m.status)) {
        throw new DraftInvalidError("media");
      }
      if (m.ownerId !== article.authorId && !isStaff(user)) throw new DraftInvalidError("media");
    }
  }

  const [category, tags] = await Promise.all([
    input.categoryId
      ? db.category.findUnique({ where: { id: input.categoryId }, select: { id: true } })
      : null,
    db.tag.findMany({ where: { id: { in: input.tagIds } }, select: { id: true } }),
  ]);
  if (input.categoryId && !category) throw new DraftInvalidError("category");

  // The slug follows the title until the article is first published (then redirects take over).
  const slug =
    !article.publishedRevisionId && input.title.trim().length >= 3
      ? await uniqueSlug(input.title, article.id)
      : article.slug;

  const saved = await db.$transaction(async (tx) => {
    // Guard against a concurrent save between the check above and this write.
    const updated = await tx.articleRevision.updateMany({
      where: { id: revision.id, updatedAt: revision.updatedAt, lockedAt: null },
      data: {
        title: input.title.trim(),
        summary: input.summary.trim(),
        content,
        disclosure: input.disclosure.trim() || null,
        rightsConfirmed: input.rightsConfirmed,
        consentConfirmed: input.consentConfirmed,
        wordCount: wordCount(docToPlainText(content)),
      },
    });
    if (updated.count === 0) throw new DraftConflictError();
    await tx.reference.deleteMany({ where: { revisionId: revision.id } });
    await tx.reference.createMany({
      data: referenceRows(input.references).map((r) => ({ ...r, revisionId: revision.id })),
    });
    await tx.mediaUsage.deleteMany({ where: { revisionId: revision.id } });
    await tx.mediaUsage.createMany({
      data: refs.map((r) => ({ mediaId: r.id, revisionId: revision.id })),
    });
    await tx.articleTag.deleteMany({ where: { articleId: article.id } });
    await tx.articleTag.createMany({
      data: tags.map((t) => ({ articleId: article.id, tagId: t.id })),
    });
    await tx.article.update({
      where: { id: article.id },
      data: { categoryId: category?.id ?? null, slug },
    });
    return tx.articleRevision.findUniqueOrThrow({
      where: { id: revision.id },
      select: { updatedAt: true },
    });
  });
  return { updatedAt: saved.updatedAt.toISOString(), slug };
}

/** Throws unless the draft passes the checklist that every article must pass before review. */
export function assertComplete(
  categoryId: string | null,
  rev: Pick<
    ArticleRevision,
    "title" | "summary" | "content" | "disclosure" | "rightsConfirmed" | "consentConfirmed"
  > & { references: { key: string }[] },
): void {
  const checklist = submissionChecklist({
    title: rev.title,
    summary: rev.summary,
    categoryId,
    content: parseDoc(rev.content),
    referenceKeys: rev.references.map((r) => r.key),
    disclosure: rev.disclosure ?? "",
    rightsConfirmed: rev.rightsConfirmed,
    consentConfirmed: rev.consentConfirmed,
  });
  if (blocksSubmission(checklist)) throw new DraftInvalidError("checklist");
}

export async function submitArticle(user: SessionUser, articleId: string) {
  const article = await db.article.findUnique({
    where: { id: articleId },
    include: { draftRevision: { include: { references: { select: { key: true } } } } },
  });
  if (!article) throw new NotFoundError();
  authorize(user, { action: "article:submit", resource: article });
  const rev = article.draftRevision;
  if (!rev || rev.lockedAt) throw new DraftInvalidError("locked");

  assertComplete(article.categoryId, rev);

  await db.$transaction(async (tx) => {
    await tx.articleRevision.update({ where: { id: rev.id }, data: { lockedAt: new Date() } });
    await tx.article.update({ where: { id: article.id }, data: { status: "SUBMITTED" } });
    await tx.articleEvent.create({
      data: {
        articleId: article.id,
        actorId: user.id,
        from: article.status,
        to: "SUBMITTED",
        revisionId: rev.id,
      },
    });
    await audit(
      {
        actor: user,
        action: "article.submit",
        targetType: "Article",
        targetId: article.id,
        after: { revision: rev.version },
      },
      tx,
    );
  });
  await notifyAdmins(
    "articleSubmitted",
    { name: user.name, title: rev.title },
    `/admin/artikler/${article.id}`,
  );
}

/** Authors delete their own drafts; staff can delete any article, published ones included. */
export async function deleteArticle(user: SessionUser, articleId: string) {
  const article = await db.article.findUnique({
    where: { id: articleId },
    include: {
      author: { select: { deletedAt: true } },
      draftRevision: { select: { title: true } },
      publishedRevision: { select: { title: true } },
    },
  });
  if (!article) throw new NotFoundError();
  authorize(user, { action: "article:delete", resource: article });
  if (article.publishedRevisionId && !isStaff(user)) throw new ForbiddenError();
  const title = article.draftRevision?.title || article.publishedRevision?.title || "";
  await db.article.delete({ where: { id: article.id } });
  await audit({
    actor: user,
    action: "article.delete",
    targetType: "Article",
    targetId: article.id,
    before: { title, status: article.status },
  });
  if (article.authorId !== user.id && !article.author.deletedAt)
    await notify(article.authorId, "articleDeleted", { title }, "/dashboard/artikler");
  if (article.publishedRevisionId) {
    revalidateTag(TAGS.articles, { expire: 0 });
    revalidateTag(TAGS.taxonomy, { expire: 0 });
    revalidateTag(TAGS.article(article.id), { expire: 0 });
  }
}
