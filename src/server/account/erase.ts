import type { Prisma, PrismaClient } from "@/generated/prisma/client";

import { log } from "../log";
import { publicPrefix } from "../media/keys";

/**
 * Account erasure shared by the app (self-service) and the worker (retention), so no
 * `server-only` guard. See docs/DECISIONS.md D29 and D38.
 */

type ErasableUser = { id: string; email: string };

/**
 * Removes everything identifying from the database. The user row is kept (anonymised, `deletedAt`
 * set) so that audit entries and other people's article history stay consistent. `guard` adds
 * conditions the account must still meet; if it no longer does, nothing is changed.
 * Returns the ids of the deleted articles, or null if the guard did not match.
 */
export async function eraseAccountData(
  db: PrismaClient,
  user: ErasableUser,
  recordAudit: (tx: Prisma.TransactionClient, articlesDeleted: number) => Promise<unknown>,
  guard: Prisma.UserWhereInput = {},
): Promise<string[] | null> {
  const userId = user.id;
  return db.$transaction(async (tx) => {
    // First, so the row lock keeps a simultaneous approval from being overwritten.
    const { count } = await tx.user.updateMany({
      where: { AND: [{ id: userId, deletedAt: null }, guard] },
      data: {
        name: "Slettet bruker",
        email: `slettet-${userId}@slettet.invalid`,
        emailVerified: false,
        image: null,
        status: "REJECTED",
        statusReason: null,
        twoFactorEnabled: false,
        deletedAt: new Date(),
      },
    });
    if (count === 0) return null;
    // The user's own articles (and with them revisions, comments, events and media usages).
    const articles = await tx.article.findMany({
      where: { authorId: userId },
      select: { id: true },
    });
    await tx.article.deleteMany({ where: { authorId: userId } });
    await tx.professionalProfile.deleteMany({ where: { userId } });
    await tx.session.deleteMany({ where: { userId } });
    await tx.account.deleteMany({ where: { userId } });
    await tx.twoFactor.deleteMany({ where: { userId } });
    await tx.notification.deleteMany({ where: { userId } });
    await tx.verification.deleteMany({ where: { identifier: user.email } });
    // The audit log is append-only (database trigger) and kept 5 years as a security record,
    // so earlier entries keep the address until retention removes them (docs/DECISIONS.md D29).
    await recordAudit(tx, articles.length);
    return articles.map((a) => a.id);
  });
}

export type FileStore = {
  deletePrefix(bucket: "public", prefix: string): Promise<void>;
  deleteObject(bucket: "private", key: string): Promise<void>;
};

/**
 * Deletes files uploaded by erased accounts that no remaining content uses (credential documents
 * included, their rows went with the profile). The database row is only removed once its files are
 * gone, so the daily job tries again after a storage error.
 */
export async function purgeErasedAccountFiles(
  db: PrismaClient,
  files: FileStore,
  ownerId?: string,
): Promise<number> {
  const media = await db.media.findMany({
    where: {
      ownerId,
      owner: { deletedAt: { not: null } },
      usages: { none: {} },
      profilePhotos: { none: {} },
    },
    select: { id: true, originalKey: true },
  });
  let removed = 0;
  for (const m of media) {
    try {
      await files.deletePrefix("public", publicPrefix(m.id));
      await files.deleteObject("private", m.originalKey);
      await db.media.delete({ where: { id: m.id } });
      removed++;
    } catch (err) {
      log.error({ err, mediaId: m.id }, "account deletion: storage cleanup failed");
    }
  }
  return removed;
}
