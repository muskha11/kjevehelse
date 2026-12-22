"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { fieldErrorsFrom, type FormState } from "@/lib/form-state";

import { AccountDeletionBlocked, assertCanDelete, deleteAccount } from "../account/gdpr";
import { actionUser } from "../auth/session";
import { verifyPassword } from "../auth/password";
import { db } from "../db";
import { emails } from "../mail/messages";
import { sendEmailInBackground } from "../mail/send";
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
  if (!ok) return { status: "error", fieldErrors: { password: "account.wrongPassword" } };

  const { email, name } = user;
  await deleteAccount(user);
  sendEmailInBackground(email, emails.accountDeleted(name), "account-deleted");
  redirect("/konto-slettet");
}
