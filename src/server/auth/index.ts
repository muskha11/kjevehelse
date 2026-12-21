import "server-only";

import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins/two-factor";

import { env } from "@/env";
import { AUTH_COOKIE_PREFIX } from "@/lib/auth-cookie";

import { db } from "../db";
import { log } from "../log";
import { emails } from "../mail/messages";
import { sendEmailInBackground } from "../mail/send";
import { onEmailVerified } from "./lifecycle";
import { hashPassword, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, verifyPassword } from "./password";

/**
 * HTTP endpoints of Better Auth that stay reachable from the browser. Everything else
 * (sign-up, sign-in, 2FA, password changes, …) runs through our Server Actions, which add
 * rate limiting, bot protection, account-status checks and audit logging.
 */
const PUBLIC_HTTP_PATHS = ["/verify-email", "/get-session", "/sign-out", "/ok", "/error"];
const PUBLIC_HTTP_PREFIXES = ["/reset-password/"];

const httpAllowlist: BetterAuthPlugin = {
  id: "kjevehelse-http-allowlist",
  onRequest: async (request) => {
    const path = new URL(request.url).pathname.replace(/^\/api\/auth/, "");
    const allowed =
      PUBLIC_HTTP_PATHS.includes(path) ||
      PUBLIC_HTTP_PREFIXES.some((prefix) => path.startsWith(prefix));
    if (!allowed) return { response: new Response("Not Found", { status: 404 }) };
  },
};

export const auth = betterAuth({
  appName: "KjeveHelse",
  baseURL: env.APP_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.APP_URL],
  database: prismaAdapter(db, { provider: "postgresql", transaction: true }),

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    autoSignIn: false,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
    password: { hash: hashPassword, verify: verifyPassword },
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      sendEmailInBackground(user.email, emails.reset(user.name, url), "password-reset");
    },
    onPasswordReset: async ({ user }) => {
      sendEmailInBackground(user.email, emails.passwordChanged(user.name), "password-reset-done");
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: false,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      sendEmailInBackground(user.email, emails.verify(user.name, url), "verify-email");
    },
    afterEmailVerification: async (user) => {
      await onEmailVerified(user.id).catch((err: unknown) =>
        log.error({ err, userId: user.id }, "post-verification hook failed"),
      );
    },
  },

  user: {
    additionalFields: {
      role: { type: "string", input: false, defaultValue: "PENDING_PROFESSIONAL" },
      status: { type: "string", input: false, defaultValue: "PENDING" },
      statusReason: { type: "string", input: false, required: false },
      deletedAt: { type: "date", input: false, required: false },
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    // Sensitive actions (password, email, 2FA, deletion, role changes) need a session this fresh.
    freshAge: 60 * 10,
  },

  databaseHooks: {
    session: {
      create: {
        // Last line of defence: no session is ever created for blocked or deleted accounts.
        before: async (session) => {
          const user = await db.user.findUnique({
            where: { id: session.userId },
            select: { status: true, deletedAt: true },
          });
          if (!user || user.deletedAt || user.status === "SUSPENDED" || user.status === "REJECTED")
            return false;
        },
      },
    },
  },

  rateLimit: {
    enabled: true,
    storage: "database",
    modelName: "authRateLimit",
    window: 60,
    max: 60,
  },

  advanced: {
    cookiePrefix: AUTH_COOKIE_PREFIX,
    useSecureCookies: env.APP_URL.startsWith("https://"),
    ipAddress: { ipAddressHeaders: ["x-real-ip", "x-forwarded-for"] },
  },

  plugins: [
    httpAllowlist,
    twoFactor({ issuer: "KjeveHelse", skipVerificationOnEnable: false }),
    // Must be last: lets Server Actions set auth cookies.
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
