import type { PrismaClient } from "@/generated/prisma/client";

/** Retention promised in the privacy notice: contact messages are kept for 12 months. */
export const CONTACT_RETENTION_DAYS = 365;

export async function dailyMaintenance(db: PrismaClient, now = new Date()) {
  const cutoff = new Date(now.getTime() - CONTACT_RETENTION_DAYS * 86_400_000);
  const contact = await db.contactMessage.deleteMany({ where: { createdAt: { lt: cutoff } } });
  if (contact.count > 0) {
    await db.auditLog.create({
      data: {
        action: "retention.contactMessages",
        targetType: "ContactMessage",
        after: { deleted: contact.count, olderThan: cutoff.toISOString() },
      },
    });
  }
  return { contactMessagesDeleted: contact.count };
}
