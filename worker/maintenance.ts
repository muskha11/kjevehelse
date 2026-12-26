import type { PrismaClient } from "@/generated/prisma/client";
import { type FileStore, purgeErasedAccountFiles } from "@/server/account/erase";

import { deleteStaleRegistrations } from "./registrations";

/**
 * Retention promised in the privacy notice and docs/PLAN.md §5. Runs daily from the worker.
 * Audit rows record what was removed (counts only, never the data itself).
 */
export const RETENTION = {
  contactMessagesDays: 365,
  /** A little over 5 years, so the database guard (migration audit_log_retention_guard) never refuses. */
  auditLogDays: 5 * 366,
  readNotificationsDays: 180,
  /** Rejected, or never confirmed by email: 6 months (docs/DECISIONS.md D38). */
  staleRegistrationsDays: 183,
  /** Rate-limit windows are at most an hour; a day of slack keeps in-flight windows intact. */
  rateLimitDays: 1,
} as const;

const DAY = 86_400_000;

export async function dailyMaintenance(db: PrismaClient, files: FileStore, now = new Date()) {
  const before = (days: number) => new Date(now.getTime() - days * DAY);
  const [contact, audit, notifications, rateLimits, authRateLimits, sessions, verifications] =
    await db.$transaction([
      db.contactMessage.deleteMany({
        where: { createdAt: { lt: before(RETENTION.contactMessagesDays) } },
      }),
      db.auditLog.deleteMany({ where: { createdAt: { lt: before(RETENTION.auditLogDays) } } }),
      db.notification.deleteMany({
        where: {
          readAt: { not: null },
          createdAt: { lt: before(RETENTION.readNotificationsDays) },
        },
      }),
      db.rateLimit.deleteMany({ where: { resetAt: { lt: before(RETENTION.rateLimitDays) } } }),
      db.authRateLimit.deleteMany({
        where: { lastRequest: { lt: BigInt(before(RETENTION.rateLimitDays).getTime()) } },
      }),
      db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
      db.verification.deleteMany({ where: { expiresAt: { lt: now } } }),
    ]);
  // Every deleted registration gets its own audit entry.
  const registrations = await deleteStaleRegistrations(
    db,
    before(RETENTION.staleRegistrationsDays),
  );
  const erasedAccountFiles = await purgeErasedAccountFiles(db, files);
  const result = {
    registrations,
    erasedAccountFiles,
    contactMessages: contact.count,
    auditLog: audit.count,
    notifications: notifications.count,
    rateLimits: rateLimits.count + authRateLimits.count,
    sessions: sessions.count,
    verifications: verifications.count,
  };
  // Only personal-data removals are worth an audit entry; housekeeping rows are just logged.
  if (result.contactMessages + result.auditLog + result.notifications > 0) {
    await db.auditLog.create({
      data: {
        action: "retention.daily",
        targetType: "System",
        after: {
          contactMessages: result.contactMessages,
          auditLog: result.auditLog,
          notifications: result.notifications,
        },
      },
    });
  }
  return result;
}
