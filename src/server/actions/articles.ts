"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";

import { dynamicRoute } from "@/lib/route";
import { draftSchema } from "@/lib/validation/article";

import { NotFoundError } from "../api";
import {
  createDraft,
  deleteArticle,
  DraftConflictError,
  DraftInvalidError,
  saveDraft,
  startRevision,
  submitArticle,
} from "../articles/drafts";
import { publishDirect, ReviewError } from "../articles/review";
import { actionUser } from "../auth/session";
import { log } from "../log";
import { ForbiddenError } from "../policy";

export type SaveResult =
  | { ok: true; updatedAt: string; slug: string }
  | {
      ok: false;
      error:
        | "conflict"
        | "content"
        | "media"
        | "category"
        | "locked"
        | "invalid"
        | "forbidden"
        | "server";
    };

function errorCode(err: unknown) {
  if (err instanceof DraftConflictError) return "conflict" as const;
  if (err instanceof DraftInvalidError)
    return err.code as "content" | "media" | "category" | "locked";
  if (err instanceof ZodError) return "invalid" as const;
  if (err instanceof ForbiddenError || err instanceof NotFoundError) return "forbidden" as const;
  log.error({ err }, "article action failed");
  return "server" as const;
}

export async function createArticleAction(): Promise<void> {
  const user = await actionUser();
  const id = await createDraft(user);
  redirect(dynamicRoute(`/dashboard/artikler/${id}`));
}

export async function saveDraftAction(input: unknown): Promise<SaveResult> {
  try {
    const user = await actionUser();
    return { ok: true, ...(await saveDraft(user, draftSchema.parse(input))) };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
}

export async function submitArticleAction(
  articleId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await actionUser();
    await submitArticle(user, articleId);
  } catch (err) {
    return { ok: false, error: err instanceof DraftInvalidError ? err.code : errorCode(err) };
  }
  revalidatePath("/dashboard/artikler");
  return { ok: true };
}

/** Administrators only: publish without a separate review. */
export async function publishDirectAction(
  articleId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await publishDirect(await actionUser(), articleId);
  } catch (err) {
    if (err instanceof ReviewError) return { ok: false, error: err.code };
    return { ok: false, error: errorCode(err) };
  }
  revalidatePath("/dashboard/artikler");
  return { ok: true };
}

export async function startRevisionAction(articleId: string): Promise<void> {
  const user = await actionUser();
  await startRevision(user, articleId);
  redirect(dynamicRoute(`/dashboard/artikler/${articleId}`));
}

export async function deleteArticleAction(articleId: string): Promise<void> {
  const user = await actionUser();
  await deleteArticle(user, articleId);
  redirect("/dashboard/artikler?slettet=1");
}

/** From the admin pages, where any article can be deleted. */
export async function deleteAnyArticleAction(formData: FormData): Promise<void> {
  const user = await actionUser();
  await deleteArticle(user, String(formData.get("articleId") ?? ""));
  redirect("/admin/artikler?status=all&slettet=1");
}
