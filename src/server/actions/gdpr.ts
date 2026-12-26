"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { fieldErrorsFrom, type FormState } from "@/lib/form-state";

import {
  AccountDeletionBlocked,
  assertCanDelete,
  deleteAccount,
  deleteUserAsAdmin,
} from "../account/gdpr";
import { actionUser, type SessionUser } from "../auth/session";
import { verifyPassword } from "../auth/password";
import { db } from "../db";
import { emails } from "../mail/messages";
import { sendEmailInBackground } from "../mail/send";
import { authorize } from "../policy";
import { limitRequest } from "../rate-limit";

const schema = z.object({
  password: z.string().min(1, "validation.required").max(128),
  confirm: z.literal("SLETT", { error: "account.delete.confirmMismatch" }),
});

/** Erases the signed-in account after re-entering the password (docs/PLAN.md §5 re-authentication). */
export async function deleteAccountAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await actionUser();
  try {
    assertCanDelete(user);
  } catch (err) {
    if (err instanceof AccountDeletionBlocked)
      return { status: "error", message: "account.delete.staffBlocked" };
    throw err;
  }
  const problem = await confirmDeletion(user, formData);
  if (problem) return problem;

  const { email, name } = user;
  await deleteAccount(user);
  sendEmailInBackground(email, emails.accountDeleted(name), "account-deleted");
  redirect("/konto-slettet");
}

/** Erases someone else's account. Administrators only, with their own password. */
export async function deleteUserAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await actionUser();
  authorize(admin, { action: "user:delete" });
  const userId = z.string().min(1).max(100).parse(formData.get("userId"));
  if (userId === admin.id) return { status: "error", message: "account.delete.staffBlocked" };
  const problem = await confirmDeletion(admin, formData);
  if (problem) return problem;

  const deleted = await deleteUserAsAdmin(admin, userId);
  if (deleted)
    sendEmailInBackground(
      deleted.email,
      emails.accountDeletedByAdmin(deleted.name),
      "account-deleted",
    );
  redirect("/admin/brukere?slettet=1");
}

/** The typed confirmation and the signed-in user's own password. Returns the error, if any. */
async function confirmDeletion(user: SessionUser, formData: FormData): Promise<FormState | null> {
  const parsed = schema.safeParse({
    password: formData.get("password"),
    confirm: String(formData.get("confirm") ?? "").trim(),
  });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  if (!(await limitRequest("accountDelete", user.id)).ok)
    return { status: "error", message: "errors.rateLimited" };

  const credential = await db.account.findFirst({
    where: { userId: user.id, providerId: "credential" },
    select: { password: true },
  });
  const ok = credential?.password
    ? await verifyPassword({ hash: credential.password, password: parsed.data.password })
    : false;
  return ok ? null : { status: "error", fieldErrors: { password: "account.wrongPassword" } };
}
