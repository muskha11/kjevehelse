import "server-only";

import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { cache } from "react";

import type { AccountStatus, Role } from "@/generated/prisma/enums";

import { type Action, type Actor, can, ForbiddenError } from "../policy";
import { auth } from "./index";

export type SessionUser = Actor & { email: string; name: string };

/** Current session (deduplicated per request). Always read from the database, never a cookie cache. */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const session = await getSession();
  if (!session) return null;
  const u = session.user;
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role as Role,
    status: u.status as AccountStatus,
    emailVerified: u.emailVerified,
    twoFactorEnabled: u.twoFactorEnabled ?? false,
    deletedAt: u.deletedAt ?? null,
  };
});

/** For pages: redirect to login when signed out. */
export async function requireUser(next?: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(next ? `/logg-inn?neste=${encodeURIComponent(next)}` : "/logg-inn");
  return user;
}

export function isStaff(user: Pick<Actor, "role">): boolean {
  return user.role === "ADMIN" || user.role === "EDITOR";
}

/**
 * For admin pages: staff only, and staff without 2FA are sent to set it up first.
 * Everyone else gets a 403 (app/forbidden.tsx).
 */
export async function requireStaff(
  action: Action = { action: "admin:access" },
): Promise<SessionUser> {
  const user = await requireUser("/admin");
  if (isStaff(user) && !user.twoFactorEnabled) redirect("/dashboard/konto?krav=2fa");
  if (!can(user, action)) forbidden();
  return user;
}

/** For Server Actions: returns the user or throws (never redirects). */
export async function actionUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new ForbiddenError("Not signed in");
  return user;
}

/** True when the session was created recently enough for sensitive changes. */
export async function isFreshSession(maxAgeSec = 600): Promise<boolean> {
  const session = await getSession();
  if (!session) return false;
  return Date.now() - new Date(session.session.createdAt).getTime() < maxAgeSec * 1000;
}
