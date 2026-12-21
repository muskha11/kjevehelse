"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import type { FormState } from "@/lib/form-state";
import { osloLocalToDate } from "@/lib/oslo-time";
import { REVIEW_ACTIONS } from "@/lib/workflow";

import { NotFoundError } from "../api";
import { DraftInvalidError, restoreRevision } from "../articles/drafts";
import { addReviewComment, COMMENT_MAX, ReviewError, reviewArticle } from "../articles/review";
import { audit } from "../audit";
import { actionUser } from "../auth/session";
import { TAGS } from "../cache-tags";
import { db } from "../db";
import { log } from "../log";
import { authorize, ForbiddenError } from "../policy";

const id = z.string().min(1).max(100);

function failure(err: unknown): FormState {
  if (err instanceof ReviewError) {
    return err.code === "messageRequired"
      ? {
          status: "error",
          message: "errors.validation",
          fieldErrors: { message: "admin.review.errors.messageRequired" },
        }
      : err.code === "scheduleInvalid"
        ? {
            status: "error",
            message: "errors.validation",
            fieldErrors: { scheduledAt: "admin.review.errors.scheduleInvalid" },
          }
        : { status: "error", message: `admin.review.errors.${err.code}` };
  }
  if (err instanceof DraftInvalidError)
    return { status: "error", message: "admin.review.errors.notAllowed" };
  if (err instanceof ForbiddenError) return { status: "error", message: "errors.forbidden" };
  if (err instanceof NotFoundError) return { status: "error", message: "errors.generic" };
  log.error({ err }, "review action failed");
  return { status: "error", message: "errors.generic" };
}

const reviewSchema = z.object({
  articleId: id,
  action: z.enum(REVIEW_ACTIONS),
  message: z.string().max(COMMENT_MAX).default(""),
  scheduledAt: z.string().max(20).default(""),
});

export async function reviewAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = reviewSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: "errors.validation" };
  const { articleId, action, message, scheduledAt } = parsed.data;
  try {
    await reviewArticle(await actionUser(), articleId, action, {
      message,
      scheduledAt: action === "schedule" ? osloLocalToDate(scheduledAt) : null,
    });
  } catch (err) {
    return { ...failure(err), values: { message, scheduledAt } };
  }
  revalidatePath(`/admin/artikler/${articleId}`);
  return { status: "success", message: `admin.review.done.${action}` };
}

export async function addCommentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ articleId: id, body: z.string().max(COMMENT_MAX) })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: "errors.validation" };
  try {
    await addReviewComment(await actionUser(), parsed.data.articleId, parsed.data.body);
  } catch (err) {
    return {
      ...failure(err),
      values: { body: parsed.data.body },
      fieldErrors:
        err instanceof ReviewError ? { body: "admin.review.errors.commentRequired" } : undefined,
    };
  }
  revalidatePath(`/admin/artikler/${parsed.data.articleId}`);
  revalidatePath(`/dashboard/artikler/${parsed.data.articleId}`);
  return { status: "success", message: "admin.review.commentAdded" };
}

export async function restoreRevisionAction(formData: FormData): Promise<void> {
  const { articleId, revisionId } = z
    .object({ articleId: id, revisionId: id })
    .parse(Object.fromEntries(formData));
  await restoreRevision(await actionUser(), articleId, revisionId);
  revalidatePath(`/admin/artikler/${articleId}`);
  revalidatePath(`/dashboard/artikler/${articleId}`);
}

export async function toggleFeaturedAction(formData: FormData): Promise<void> {
  const { articleId } = z.object({ articleId: id }).parse(Object.fromEntries(formData));
  const user = await actionUser();
  authorize(user, { action: "article:publish" });
  const a = await db.article.findUniqueOrThrow({
    where: { id: articleId },
    select: { featured: true },
  });
  await db.article.update({ where: { id: articleId }, data: { featured: !a.featured } });
  await audit({
    actor: user,
    action: "article.featured",
    targetType: "Article",
    targetId: articleId,
    after: { featured: !a.featured },
  });
  revalidateTag(TAGS.articles, { expire: 0 });
  revalidatePath(`/admin/artikler/${articleId}`);
}

const BULK = ["unpublish", "feature", "unfeature"] as const;

/** Bulk actions from the article list. Each article goes through the same checks as one by one. */
export async function bulkArticlesAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ bulk: z.enum(BULK), ids: z.array(id).min(1).max(100) })
    .safeParse({ bulk: formData.get("bulk"), ids: formData.getAll("ids") });
  if (!parsed.success) return { status: "error", message: "admin.articles.bulkNothing" };
  const user = await actionUser();
  const { bulk, ids } = parsed.data;
  let done = 0;
  let skipped = 0;
  for (const articleId of ids) {
    try {
      if (bulk === "unpublish") {
        await reviewArticle(user, articleId, "unpublish");
      } else {
        authorize(user, { action: "article:publish" });
        await db.article.update({
          where: { id: articleId },
          data: { featured: bulk === "feature" },
        });
        await audit({
          actor: user,
          action: "article.featured",
          targetType: "Article",
          targetId: articleId,
          after: { featured: bulk === "feature" },
        });
      }
      done++;
    } catch (err) {
      if (err instanceof ForbiddenError) return { status: "error", message: "errors.forbidden" };
      skipped++;
    }
  }
  revalidateTag(TAGS.articles, { expire: 0 });
  revalidatePath("/admin/artikler");
  return {
    status: "success",
    message: skipped ? "admin.articles.bulkPartial" : "admin.articles.bulkDone",
    values: { done: String(done), skipped: String(skipped) },
  };
}
