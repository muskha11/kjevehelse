import "server-only";

import type { Prisma } from "@/generated/prisma/client";

import { db } from "./db";

/**
 * In-app notifications. `type` maps to the message key `notifications.<type>`; `data` holds the
 * interpolation values. Rendering happens in the dashboard/admin UI.
 */
export async function notify(
  userId: string,
  type: string,
  data: Record<string, string | number> = {},
  href?: string,
): Promise<void> {
  await db.notification.create({
    data: { userId, type, data: data as Prisma.InputJsonValue, href },
  });
}

export async function notifyAdmins(
  type: string,
  data: Record<string, string | number> = {},
  href?: string,
): Promise<void> {
  const admins = await db.user.findMany({
    where: { role: "ADMIN", status: "APPROVED", deletedAt: null },
    select: { id: true },
  });
  if (admins.length === 0) return;
  await db.notification.createMany({
    data: admins.map((a) => ({ userId: a.id, type, data: data as Prisma.InputJsonValue, href })),
  });
}
