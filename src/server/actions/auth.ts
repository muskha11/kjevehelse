"use server";

import { isAPIError } from "better-auth/api";
import type { Route } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { env } from "@/env";
import { echoValues, fieldErrorsFrom, type FormState } from "@/lib/form-state";
import { dynamicRoute } from "@/lib/route";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  twoFactorSchema,
} from "@/lib/validation/auth";

import { audit } from "../audit";
import { auth } from "../auth";
import { getCurrentUser, isStaff } from "../auth/session";
import { db } from "../db";
import { log } from "../log";
import { emails } from "../mail/messages";
import { sendEmailInBackground } from "../mail/send";
import { limitRequest } from "../rate-limit";
import { getClientIp } from "../request";
import { getSettings } from "../settings";
import { verifyTurnstile } from "../turnstile";
import {
  storeProfessionalDocument,
  uniqueProfileSlug,
  UploadRejectedError,
} from "./registration-helpers";

const rateLimited: FormState = { status: "error", message: "errors.rateLimited" };

function errorCode(err: unknown): string | undefined {
  if (!isAPIError(err)) return undefined;
  const body = err.body as { code?: string } | undefined;
  return body?.code;
}

/** `next` has passed nextPathSchema, so it is a same-site path. */
async function landingFor(next: string | undefined): Promise<Route> {
  if (next) return dynamicRoute(next);
  const user = await getCurrentUser();
  return user && isStaff(user) ? "/admin" : "/dashboard";
}

// ---------------------------------------------------------------------------
// Login + 2FA
// ---------------------------------------------------------------------------

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  const values = echoValues(formData);
  if (!parsed.success)
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values };
  const { email, password, next } = parsed.data;

  if (!(await limitRequest("login", email)).ok) return { ...rateLimited, values };

  let twoFactorRedirect = false;
  try {
    const result = await auth.api.signInEmail({
      body: { email, password, rememberMe: true },
      headers: await headers(),
    });
    twoFactorRedirect = "twoFactorRedirect" in result && result.twoFactorRedirect === true;
  } catch (err) {
    const code = errorCode(err);
    if (code === "EMAIL_NOT_VERIFIED") {
      // Correct password but unverified: resend the link (rate limited) and explain.
      if ((await limitRequest("verifyResend", email)).ok) {
        await auth.api
          .sendVerificationEmail({ body: { email, callbackURL: "/logg-inn?verifisert=1" } })
          .catch(() => undefined);
      }
      return { status: "error", message: "auth.emailNotVerified", values };
    }
    if (code === "FAILED_TO_CREATE_SESSION")
      return { status: "error", message: "auth.accountBlocked", values };
    if (code !== "INVALID_EMAIL_OR_PASSWORD")
      log.warn({ err: String(err) }, "login failed unexpectedly");
    return { status: "error", message: "auth.invalidCredentials", values };
  }

  if (twoFactorRedirect) {
    redirect(next ? `/to-faktor?neste=${encodeURIComponent(next)}` : "/to-faktor");
  }
  await auditPrivilegedLogin();
  redirect(await landingFor(next));
}

async function auditPrivilegedLogin(): Promise<void> {
  const user = await getCurrentUser();
  if (user && isStaff(user)) {
    await audit({ actor: user, action: "auth.login", targetType: "user", targetId: user.id });
  }
}

export async function twoFactorAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = twoFactorSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  if (!(await limitRequest("twoFactor")).ok) return rateLimited;

  const { code, method, next } = parsed.data;
  try {
    const h = await headers();
    if (method === "backup") await auth.api.verifyBackupCode({ body: { code }, headers: h });
    else await auth.api.verifyTOTP({ body: { code }, headers: h });
  } catch (err) {
    const c = errorCode(err);
    if (c === "INVALID_TWO_FACTOR_COOKIE")
      return { status: "error", message: "auth.twoFactorExpired" };
    return {
      status: "error",
      message: "auth.twoFactorInvalid",
      fieldErrors: { code: "auth.twoFactorInvalid" },
    };
  }
  await auditPrivilegedLogin();
  redirect(await landingFor(next));
}

export async function logoutAction(): Promise<void> {
  await auth.api.signOut({ headers: await headers() }).catch(() => undefined);
  redirect("/logg-inn?utlogget=1");
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = echoValues(formData);
  const site = await getSettings("site");
  if (!site.registrationOpen)
    return { status: "error", message: "auth.registrationClosed", values };

  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values };
  const data = parsed.data;

  if (!(await limitRequest("register")).ok) return { ...rateLimited, values };
  const token = formData.get("cf-turnstile-response");
  if (!(await verifyTurnstile(typeof token === "string" ? token : null, await getClientIp()))) {
    return { status: "error", message: "validation.captcha", values };
  }

  const document = formData.get("document");
  const file = document instanceof File && document.size > 0 ? document : null;

  // Email-enumeration protection: an existing address gets a notice by email, and the form
  // responds exactly as for a new registration.
  const existing = await db.user.findUnique({
    where: { email: data.email },
    select: { name: true },
  });
  if (existing) {
    sendEmailInBackground(
      data.email,
      emails.alreadyRegistered(existing.name, `${env.APP_URL}/glemt-passord`),
      "already-registered",
    );
    redirect("/bekreft-epost");
  }

  let userId: string;
  try {
    const res = await auth.api.signUpEmail({
      body: {
        name: data.name,
        email: data.email,
        password: data.password,
        callbackURL: "/logg-inn?verifisert=1",
      },
    });
    userId = res.user.id;
  } catch (err) {
    if (
      errorCode(err) === "USER_ALREADY_EXISTS" ||
      errorCode(err) === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
    ) {
      redirect("/bekreft-epost");
    }
    log.error({ err: String(err) }, "sign-up failed");
    return { status: "error", message: "errors.generic", values };
  }

  try {
    await db.professionalProfile.create({
      data: {
        userId,
        slug: await uniqueProfileSlug(data.name),
        profession: data.profession,
        professionOther: data.profession === "ANNET" ? data.professionOther : null,
        hprNumber: data.hprNumber || null,
        authorization: data.authorization || null,
        workplace: data.workplace,
        city: data.city,
        visible: false,
        termsAcceptedAt: new Date(),
      },
    });
    if (file) await storeProfessionalDocument(userId, file);
  } catch (err) {
    // Roll back the half-created account so the person can simply try again.
    await db.user.delete({ where: { id: userId } }).catch(() => undefined);
    if (err instanceof UploadRejectedError) {
      return { status: "error", fieldErrors: { document: err.messageKey }, values };
    }
    log.error({ err: String(err) }, "profile creation failed");
    return { status: "error", message: "errors.generic", values };
  }

  redirect("/bekreft-epost");
}

export async function resendVerificationAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = forgotPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  if (!(await limitRequest("verifyResend", parsed.data.email)).ok) return rateLimited;
  await auth.api
    .sendVerificationEmail({
      body: { email: parsed.data.email, callbackURL: "/logg-inn?verifisert=1" },
    })
    .catch(() => undefined);
  return { status: "success", message: "auth.resendDone" };
}

// ---------------------------------------------------------------------------
// Password reset
// ---------------------------------------------------------------------------

export async function forgotPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = forgotPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  if (!(await limitRequest("passwordReset", parsed.data.email)).ok) return rateLimited;
  await auth.api
    .requestPasswordReset({
      body: { email: parsed.data.email, redirectTo: "/tilbakestill-passord" },
    })
    .catch(() => undefined);
  return { status: "success", message: "auth.forgotDone" };
}

export async function resetPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  if (!(await limitRequest("passwordReset")).ok) return rateLimited;
  try {
    await auth.api.resetPassword({
      body: { newPassword: parsed.data.password, token: parsed.data.token },
    });
  } catch {
    return { status: "error", message: "auth.resetInvalid" };
  }
  redirect("/logg-inn?nytt-passord=1");
}
