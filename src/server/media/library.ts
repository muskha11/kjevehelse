import "server-only";

import { NotFoundError } from "../api";
import { audit } from "../audit";
import type { SessionUser } from "../auth/session";
import { db } from "../db";
import { authorize } from "../policy";
import { getSettings } from "../settings";
import * as storage from "../storage/s3";
import { publicPrefix } from "./keys";

export class MediaInUseError extends Error {}

async function owned(user: SessionUser, id: string, action: "media:read" | "media:delete") {
  const media = await db.media.findUnique({
    where: { id },
    include: {
      _count: { select: { usages: true, profilePhotos: true } },
      document: { select: { id: true } },
    },
  });
  if (!media || media.kind === "DOCUMENT") throw new NotFoundError();
  authorize(user, { action, resource: { ownerId: media.ownerId } });
  return media;
}

export async function updateMediaAlt(user: SessionUser, id: string, alt: string) {
  // Editing metadata needs the same right as deleting: owner or staff.
  const media = await owned(user, id, "media:delete");
  await db.media.update({ where: { id: media.id }, data: { alt: alt.trim() || null } });
}

export async function deleteMedia(user: SessionUser, id: string) {
  const media = await owned(user, id, "media:delete");
  if (media._count.usages > 0 || media._count.profilePhotos > 0) throw new MediaInUseError();
  await storage.deletePrefix("public", publicPrefix(media.id));
  await storage.deleteObject("private", media.originalKey).catch(() => undefined);
  await db.media.delete({ where: { id: media.id } });
  if (media.ownerId !== user.id) {
    await audit({
      actor: user,
      action: "media.delete",
      targetType: "Media",
      targetId: media.id,
      before: { ownerId: media.ownerId, name: media.originalName },
    });
  }
}

/** Storage used by one account against its quota (failed/quarantined uploads do not count). */
export async function quotaUsage(userId: string): Promise<{ used: number; total: number }> {
  const [sum, limits] = await Promise.all([
    db.media.aggregate({
      where: { ownerId: userId, status: { notIn: ["FAILED", "QUARANTINED"] } },
      _sum: { size: true },
    }),
    getSettings("uploads"),
  ]);
  return { used: Number(sum._sum.size ?? 0n), total: limits.userQuotaMb * 1024 * 1024 };
}
