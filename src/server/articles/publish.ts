import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { parseDoc } from "@/lib/editor/schema";

import { indexArticle } from "../search/indexing";

type Publisher = { id: string; email: string } | null;
type Published = { slug: string; authorId: string; title: string };

/**
 * Makes an approved draft revision live. Shared by the admin action and the worker's
 * scheduled publishing, so it takes the client and performs no cache revalidation itself.
 * No `server-only`: the worker imports it.
 */
export async function publishApproved(
  db: PrismaClient,
  articleId: string,
  actor: Publisher,
  now = new Date(),
): Promise<Published | null> {
  return db.$transaction((tx) => publishApprovedIn(tx, articleId, actor, now));
}

/** The same inside a transaction the caller already has. */
export async function publishApprovedIn(
  tx: Prisma.TransactionClient,
  articleId: string,
  actor: Publisher,
  now: Date,
): Promise<Published | null> {
  const article = await tx.article.findUnique({
    where: { id: articleId },
    include: { draftRevision: true },
  });
  const rev = article?.draftRevision;
  // Re-checked inside the transaction: a concurrent "request changes" or a double click
  // must not publish twice or publish an unapproved revision.
  if (!article || !rev || article.status !== "APPROVED" || !rev.lockedAt) return null;

  const claimed = await tx.article.updateMany({
    where: { id: articleId, status: "APPROVED", draftRevisionId: rev.id },
    data: {
      status: "PUBLISHED",
      publishedRevisionId: rev.id,
      draftRevisionId: null,
      publishedAt: article.publishedAt ?? now,
      scheduledAt: null,
      medicallyReviewedAt: now,
    },
  });
  if (claimed.count !== 1) return null;

  await indexArticle(tx, articleId, {
    title: rev.title,
    summary: rev.summary,
    content: parseDoc(rev.content),
  });
  await tx.articleEvent.create({
    data: {
      articleId,
      actorId: actor?.id ?? null,
      from: "APPROVED",
      to: "PUBLISHED",
      revisionId: rev.id,
    },
  });
  await tx.auditLog.create({
    data: {
      actorId: actor?.id ?? null,
      actorEmail: actor?.email ?? null,
      action: actor ? "article.publish" : "article.publishScheduled",
      targetType: "Article",
      targetId: articleId,
      after: { revision: rev.version },
    },
  });
  return { slug: article.slug, authorId: article.authorId, title: rev.title };
}

/** Approved articles whose scheduled time has come. */
export async function dueScheduledArticles(db: PrismaClient, now = new Date()): Promise<string[]> {
  const rows = await db.article.findMany({
    where: { status: "APPROVED", scheduledAt: { lte: now } },
    select: { id: true },
    orderBy: { scheduledAt: "asc" },
    take: 50,
  });
  return rows.map((r) => r.id);
}
