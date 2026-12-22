import "server-only";

import { revalidateTag } from "next/cache";

import { publicPrefix } from "../media/keys";

import { audit } from "../audit";
import type { SessionUser } from "../auth/session";
import { TAGS } from "../cache-tags";
import { db } from "../db";
import { log } from "../log";
import * as storage from "../storage/client";

/**
 * GDPR export and erasure for the signed-in account (Art. 15/17/20). See docs/DECISIONS.md D29.
 */

/** Everything stored about the account, as one JSON document. */
export async function exportAccountData(userId: string) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      role: true,
      status: true,
      statusReason: true,
      twoFactorEnabled: true,
      createdAt: true,
      updatedAt: true,
      profile: {
        include: {
          documents: {
            select: {
              label: true,
              createdAt: true,
              media: { select: { originalName: true, size: true } },
            },
          },
        },
      },
      sessions: { select: { createdAt: true, updatedAt: true, expiresAt: true, userAgent: true } },
      articles: {
        select: {
          id: true,
          slug: true,
          status: true,
          publishedAt: true,
          createdAt: true,
          revisions: {
            orderBy: { createdAt: "asc" },
            select: {
              version: true,
              title: true,
              summary: true,
              content: true,
              createdAt: true,
              references: true,
            },
          },
        },
      },
      comments: { select: { articleId: true, body: true, createdAt: true } },
      media: {
        select: {
          id: true,
          kind: true,
          status: true,
          originalName: true,
          mime: true,
          size: true,
          alt: true,
          createdAt: true,
        },
      },
      notifications: {
        select: { type: true, data: true, href: true, readAt: true, createdAt: true },
      },
    },
  });
  const activity = await db.auditLog.findMany({
    where: { OR: [{ actorId: userId }, { targetId: userId }] },
    orderBy: { createdAt: "asc" },
    select: { action: true, targetType: true, targetId: true, createdAt: true },
  });
  return {
    exportedAt: new Date().toISOString(),
    notice:
      "Dette er alle opplysningene KjeveHelse har lagret om kontoen din. Passord lagres bare som en enveis-hash og er ikke med.",
    account: user,
    activity,
  };
}

export class AccountDeletionBlocked extends Error {
  constructor(readonly reason: "staff") {
    super(reason);
  }
}

/** Staff must be demoted by another admin first, so the site never loses its last administrator. */
export function assertCanDelete(user: Pick<SessionUser, "role">): void {
  if (user.role === "ADMIN" || user.role === "EDITOR") throw new AccountDeletionBlocked("staff");
}

/**
 * Erases the account. The user row is kept (anonymised, `deletedAt` set) so that audit entries
 * and other people's article history stay consistent; everything identifying is removed.
 */
export async function deleteAccount(user: SessionUser): Promise<void> {
  assertCanDelete(user);
  const userId = user.id;

  // The user's own articles (and with them revisions, comments, events and media usages).
  const articles = await db.article.findMany({
    where: { authorId: userId },
    select: { id: true, slug: true },
  });

  await db.$transaction(async (tx) => {
    await tx.article.deleteMany({ where: { authorId: userId } });
    await tx.professionalProfile.deleteMany({ where: { userId } });
    await tx.session.deleteMany({ where: { userId } });
    await tx.account.deleteMany({ where: { userId } });
    await tx.twoFactor.deleteMany({ where: { userId } });
    await tx.notification.deleteMany({ where: { userId } });
    await tx.verification.deleteMany({ where: { identifier: user.email } });
    await tx.user.update({
      where: { id: userId },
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
    // The audit log is append-only (database trigger) and kept 5 years as a security record,
    // so earlier entries keep the address until retention removes them (docs/DECISIONS.md D29).
    await audit(
      {
        actor: null,
        action: "account.deleted",
        targetType: "user",
        targetId: userId,
        after: { articlesDeleted: articles.length },
      },
      tx,
    );
  });

  // Files: everything the user uploaded that no remaining content uses (credential documents
  // included, their rows went with the profile). Storage errors are logged, never fatal.
  const media = await db.media.findMany({
    where: { ownerId: userId, usages: { none: {} }, profilePhotos: { none: {} } },
    select: { id: true, originalKey: true },
  });
  for (const m of media) {
    try {
      await storage.deletePrefix("public", publicPrefix(m.id));
      await storage.deleteObject("private", m.originalKey);
    } catch (err) {
      log.error({ err, mediaId: m.id }, "account deletion: storage cleanup failed");
    }
  }
  await db.media.deleteMany({ where: { id: { in: media.map((m) => m.id) } } });

  revalidateTag(TAGS.articles, { expire: 0 });
  revalidateTag(TAGS.professionals, { expire: 0 });
  for (const a of articles) revalidateTag(TAGS.article(a.id), { expire: 0 });
}
