"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { ContactStatus } from "@/generated/prisma/enums";
import { fieldErrorsFrom, echoValues, type FormState } from "@/lib/form-state";
import { chainError, redirectSchema } from "@/lib/redirects";

import { audit } from "../audit";
import { actionUser } from "../auth/session";
import { TAGS } from "../cache-tags";
import { db } from "../db";
import { authorize } from "../policy";

const id = z.string().min(1).max(100);

/* ---------- Redirects ---------- */

export async function createRedirectAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await actionUser();
  authorize(user, { action: "redirects:manage" });
  const values = echoValues(formData);
  const parsed = redirectSchema.safeParse({
    fromPath: formData.get("fromPath") ?? "",
    toPath: formData.get("toPath") ?? "",
    permanent: formData.get("permanent") === "on",
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "errors.validation",
      fieldErrors: fieldErrorsFrom(parsed.error),
      values,
    };
  }
  const existing = await db.redirect.findMany({ select: { fromPath: true, toPath: true } });
  const chain = chainError(parsed.data, existing);
  if (chain) {
    return {
      status: "error",
      message: "errors.validation",
      fieldErrors: {
        [chain === "chainTo" ? "toPath" : "fromPath"]: `admin.redirects.errors.${chain}`,
      },
      values,
    };
  }
  const created = await db.redirect.create({ data: parsed.data });
  await audit({
    actor: user,
    action: "redirect.create",
    targetType: "Redirect",
    targetId: created.id,
    after: parsed.data,
  });
  revalidateTag(TAGS.redirects, { expire: 0 });
  revalidatePath("/admin/viderekoblinger");
  return { status: "success", message: "admin.redirects.saved" };
}

export async function deleteRedirectAction(formData: FormData): Promise<void> {
  const user = await actionUser();
  authorize(user, { action: "redirects:manage" });
  const redirectId = id.parse(formData.get("id"));
  const removed = await db.redirect.delete({ where: { id: redirectId } });
  await audit({
    actor: user,
    action: "redirect.delete",
    targetType: "Redirect",
    targetId: redirectId,
    before: removed,
  });
  revalidateTag(TAGS.redirects, { expire: 0 });
  revalidatePath("/admin/viderekoblinger");
}

/* ---------- Spam filter ---------- */

const wordSchema = z.object({
  word: z.string().trim().toLowerCase().min(2, "validation.required").max(60, "validation.tooLong"),
});

export async function addBannedWordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await actionUser();
  authorize(user, { action: "settings:manage" });
  const parsed = wordSchema.safeParse({ word: formData.get("word") ?? "" });
  if (!parsed.success) {
    return {
      status: "error",
      message: "errors.validation",
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: echoValues(formData),
    };
  }
  const exists = await db.bannedWord.findUnique({ where: { word: parsed.data.word } });
  if (exists) {
    return {
      status: "error",
      message: "errors.validation",
      fieldErrors: { word: "admin.spam.duplicate" },
      values: echoValues(formData),
    };
  }
  await db.bannedWord.create({ data: parsed.data });
  await audit({
    actor: user,
    action: "spam.addWord",
    targetType: "BannedWord",
    after: parsed.data,
  });
  revalidateTag(TAGS.settings, { expire: 0 });
  revalidatePath("/admin/spamfilter");
  return { status: "success", message: "admin.spam.added" };
}

export async function removeBannedWordAction(formData: FormData): Promise<void> {
  const user = await actionUser();
  authorize(user, { action: "settings:manage" });
  const removed = await db.bannedWord.delete({ where: { id: id.parse(formData.get("id")) } });
  await audit({
    actor: user,
    action: "spam.removeWord",
    targetType: "BannedWord",
    before: { word: removed.word },
  });
  revalidateTag(TAGS.settings, { expire: 0 });
  revalidatePath("/admin/spamfilter");
}

/* ---------- Contact inbox ---------- */

const STATUSES = [
  "NEW",
  "READ",
  "REPLIED",
  "ARCHIVED",
  "SPAM",
] as const satisfies readonly ContactStatus[];

export async function setMessageStatusAction(formData: FormData): Promise<void> {
  const user = await actionUser();
  authorize(user, { action: "contact:read" });
  const { messageId, status } = z
    .object({ messageId: id, status: z.enum(STATUSES) })
    .parse({ messageId: formData.get("messageId"), status: formData.get("status") });
  await db.contactMessage.update({ where: { id: messageId }, data: { status } });
  revalidatePath("/admin/meldinger");
  revalidatePath(`/admin/meldinger/${messageId}`);
}

/** Permanent deletion; the audit entry records only that it happened, not the content. */
export async function deleteMessageAction(formData: FormData): Promise<void> {
  const user = await actionUser();
  authorize(user, { action: "contact:read" });
  const messageId = id.parse(formData.get("messageId"));
  await db.contactMessage.delete({ where: { id: messageId } });
  await audit({
    actor: user,
    action: "contact.delete",
    targetType: "ContactMessage",
    targetId: messageId,
  });
  revalidatePath("/admin/meldinger");
  redirect("/admin/meldinger");
}

export async function bulkMessagesAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await actionUser();
  authorize(user, { action: "contact:read" });
  const parsed = z
    .object({
      bulk: z.enum(["READ", "ARCHIVED", "SPAM", "delete"]),
      ids: z.array(id).min(1).max(200),
    })
    .safeParse({ bulk: formData.get("bulk"), ids: formData.getAll("ids") });
  if (!parsed.success) return { status: "error", message: "admin.inbox.bulkNothing" };
  const { bulk, ids } = parsed.data;
  const result =
    bulk === "delete"
      ? await db.contactMessage.deleteMany({ where: { id: { in: ids } } })
      : await db.contactMessage.updateMany({ where: { id: { in: ids } }, data: { status: bulk } });
  if (bulk === "delete") {
    await audit({
      actor: user,
      action: "contact.bulkDelete",
      targetType: "ContactMessage",
      after: { count: result.count },
    });
  }
  revalidatePath("/admin/meldinger");
  return {
    status: "success",
    message: "admin.inbox.bulkDone",
    values: { done: String(result.count) },
  };
}
