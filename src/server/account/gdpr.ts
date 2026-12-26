import "server-only";

import { revalidateTag } from "next/cache";

import { audit } from "../audit";
import type { SessionUser } from "../auth/session";
import { TAGS } from "../cache-tags";
import { db } from "../db";
import * as storage from "../storage/client";
import { eraseAccountData, purgeErasedAccountFiles } from "./erase";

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

/** Erases the signed-in user's account, their articles and the files nothing else uses. */
export async function deleteAccount(user: SessionUser): Promise<void> {
  assertCanDelete(user);
  const articleIds = await eraseAccountData(db, user, (tx, articlesDeleted) =>
    audit(
      {
        actor: null,
        action: "account.deleted",
        targetType: "user",
        targetId: user.id,
        after: { articlesDeleted },
      },
      tx,
    ),
  );
  await purgeErasedAccountFiles(db, storage, user.id);

  revalidateTag(TAGS.articles, { expire: 0 });
  revalidateTag(TAGS.professionals, { expire: 0 });
  for (const id of articleIds ?? []) revalidateTag(TAGS.article(id), { expire: 0 });
}
