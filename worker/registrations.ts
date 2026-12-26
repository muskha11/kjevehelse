import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { eraseAccountData } from "@/server/account/erase";
import { log } from "@/server/log";

/**
 * Registrations that never became an approved account: rejected, or the email address was never
 * confirmed. Confirmed registrations still waiting for an administrator are not touched, and
 * neither is anyone who has been approved (their role is no longer PENDING_PROFESSIONAL).
 */
export function staleRegistrationWhere(cutoff: Date): Prisma.UserWhereInput {
  return {
    role: "PENDING_PROFESSIONAL",
    deletedAt: null,
    OR: [
      // Rejecting is what last changed the row, so this counts from the rejection.
      { status: "REJECTED", updatedAt: { lt: cutoff } },
      { status: "PENDING", emailVerified: false, createdAt: { lt: cutoff } },
    ],
  };
}

export async function deleteStaleRegistrations(db: PrismaClient, cutoff: Date): Promise<number> {
  const where = staleRegistrationWhere(cutoff);
  const users = await db.user.findMany({ where, select: { id: true, email: true } });
  let deleted = 0;
  for (const user of users) {
    try {
      const erased = await eraseAccountData(
        db,
        user,
        (tx, articlesDeleted) =>
          tx.auditLog.create({
            data: {
              action: "account.deleted",
              targetType: "user",
              targetId: user.id,
              after: { reason: "retention", articlesDeleted },
            },
          }),
        where,
      );
      if (erased) deleted++;
    } catch (err) {
      // One failure must not keep the others; the next daily run tries again.
      log.error({ err, userId: user.id }, "stale registration could not be deleted");
    }
  }
  return deleted;
}
