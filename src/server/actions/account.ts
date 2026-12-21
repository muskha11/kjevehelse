"use server";

import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { fieldErrorsFrom, type FormState } from "@/lib/form-state";
import { changePasswordSchema } from "@/lib/validation/auth";

import { audit } from "../audit";
import { auth } from "../auth";
import { actionUser, getSession, isStaff } from "../auth/session";
import { db } from "../db";
import { emails } from "../mail/messages";
import { sendEmailInBackground } from "../mail/send";
import { limitRequest } from "../rate-limit";

const rateLimited: FormState = { status: "error", message: "errors.rateLimited" };
const passwordOnly = z.object({ password: z.string().min(1, "validation.required").max(128) });
const codeOnly = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "validation.twoFactorCode"),
});

/**
 * Better Auth rotates the session token when the password or 2FA state changes. The new
 * cookie only reaches the server on the next request, so these actions redirect instead of
 * re-rendering in place (which would still see the old, now revoked session).
 */
function doneRedirect(notice: "passord" | "tofaktor-pa" | "tofaktor-av"): never {
  redirect(`/dashboard/konto?endret=${notice}`);
}

function isWrongPassword(err: unknown): boolean {
  const code = isAPIError(err) ? (err.body as { code?: string } | undefined)?.code : undefined;
  return code === "INVALID_PASSWORD" || code === "INVALID_EMAIL_OR_PASSWORD";
}

export async function changePasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await actionUser();
  const parsed = changePasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  if (!(await limitRequest("login", user.email)).ok) return rateLimited;
  try {
    await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.password,
        revokeOtherSessions: true,
      },
      headers: await headers(),
    });
  } catch (err) {
    if (isWrongPassword(err))
      return { status: "error", fieldErrors: { currentPassword: "account.wrongPassword" } };
    return { status: "error", message: "errors.generic" };
  }
  await audit({
    actor: user,
    action: "account.passwordChanged",
    targetType: "user",
    targetId: user.id,
  });
  sendEmailInBackground(user.email, emails.passwordChanged(user.name), "password-changed");
  doneRedirect("passord");
}

export type TwoFactorSetup = FormState & { totpURI?: string; backupCodes?: string[] };

/** Step 1: confirm password, receive the TOTP URI and backup codes (2FA not active yet). */
export async function startTwoFactorAction(
  _prev: TwoFactorSetup,
  formData: FormData,
): Promise<TwoFactorSetup> {
  const user = await actionUser();
  const parsed = passwordOnly.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  if (!(await limitRequest("twoFactor", user.email)).ok) return rateLimited;
  try {
    const res = await auth.api.enableTwoFactor({
      body: { password: parsed.data.password },
      headers: await headers(),
    });
    if (res.method !== "totp") return { status: "error", message: "errors.generic" };
    return { status: "success", totpURI: res.totpURI, backupCodes: res.backupCodes };
  } catch (err) {
    if (isWrongPassword(err))
      return { status: "error", fieldErrors: { password: "account.wrongPassword" } };
    return { status: "error", message: "errors.generic" };
  }
}

/** Step 2: verify a code from the app, which activates 2FA. */
export async function confirmTwoFactorAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await actionUser();
  const parsed = codeOnly.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  if (!(await limitRequest("twoFactor", user.email)).ok) return rateLimited;
  try {
    await auth.api.verifyTOTP({ body: { code: parsed.data.code }, headers: await headers() });
  } catch {
    return { status: "error", fieldErrors: { code: "auth.twoFactorInvalid" } };
  }
  await audit({
    actor: user,
    action: "account.twoFactorEnabled",
    targetType: "user",
    targetId: user.id,
  });
  sendEmailInBackground(user.email, emails.twoFactorChanged(user.name, true), "2fa-enabled");
  doneRedirect("tofaktor-pa");
}

export async function disableTwoFactorAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await actionUser();
  if (isStaff(user)) return { status: "error", message: "account.twoFactorStaffLocked" };
  const parsed = passwordOnly.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  if (!(await limitRequest("twoFactor", user.email)).ok) return rateLimited;
  try {
    await auth.api.disableTwoFactor({
      body: { password: parsed.data.password },
      headers: await headers(),
    });
  } catch (err) {
    if (isWrongPassword(err))
      return { status: "error", fieldErrors: { password: "account.wrongPassword" } };
    return { status: "error", message: "errors.generic" };
  }
  await audit({
    actor: user,
    action: "account.twoFactorDisabled",
    targetType: "user",
    targetId: user.id,
  });
  sendEmailInBackground(user.email, emails.twoFactorChanged(user.name, false), "2fa-disabled");
  doneRedirect("tofaktor-av");
}

export async function regenerateBackupCodesAction(
  _prev: TwoFactorSetup,
  formData: FormData,
): Promise<TwoFactorSetup> {
  const user = await actionUser();
  const parsed = passwordOnly.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  if (!(await limitRequest("twoFactor", user.email)).ok) return rateLimited;
  try {
    const res = await auth.api.generateBackupCodes({
      body: { password: parsed.data.password },
      headers: await headers(),
    });
    await audit({
      actor: user,
      action: "account.backupCodesRegenerated",
      targetType: "user",
      targetId: user.id,
    });
    return { status: "success", message: "account.codesRegenerated", backupCodes: res.backupCodes };
  } catch (err) {
    if (isWrongPassword(err))
      return { status: "error", fieldErrors: { password: "account.wrongPassword" } };
    return { status: "error", message: "errors.generic" };
  }
}

/** Revoke one of the user's own sessions by id (tokens never leave the server). */
export async function revokeSessionAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await actionUser();
  const id = z.string().min(1).max(100).safeParse(formData.get("sessionId"));
  if (!id.success) return { status: "error", message: "errors.generic" };
  await db.session.deleteMany({ where: { id: id.data, userId: user.id } });
  return { status: "success", message: "account.sessionRevoked" };
}

export async function revokeOtherSessionsAction(): Promise<FormState> {
  const user = await actionUser();
  const current = await getSession();
  await db.session.deleteMany({ where: { userId: user.id, id: { not: current?.session.id } } });
  await audit({
    actor: user,
    action: "account.otherSessionsRevoked",
    targetType: "user",
    targetId: user.id,
  });
  return { status: "success", message: "account.othersRevoked" };
}
