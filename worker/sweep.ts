import type { PrismaClient } from "@/generated/prisma/client";
import { abortMultipart, deleteObject } from "@/server/storage/client";

/** Media stuck in the pipeline this long is queued again (lost job, worker restart, outage). */
export const STUCK_AFTER_MS = 15 * 60_000;
/** Uploads never completed within a day are removed together with any partial object. */
export const ABANDONED_AFTER_MS = 24 * 60 * 60_000;

export async function sweepMedia(
  db: PrismaClient,
  enqueue: (mediaId: string) => Promise<void>,
  now = new Date(),
): Promise<{ requeued: number; abandoned: number }> {
  const stuck = await db.media.findMany({
    where: {
      status: { in: ["SCANNING", "PROCESSING"] },
      updatedAt: { lt: new Date(now.getTime() - STUCK_AFTER_MS) },
    },
    select: { id: true },
    take: 100,
  });
  for (const m of stuck) {
    await db.media.update({ where: { id: m.id }, data: { updatedAt: now } });
    await enqueue(m.id);
  }

  const abandoned = await db.media.findMany({
    where: { status: "UPLOADING", createdAt: { lt: new Date(now.getTime() - ABANDONED_AFTER_MS) } },
    select: { id: true, originalKey: true, uploadId: true },
    take: 100,
  });
  for (const m of abandoned) {
    if (m.uploadId) await abortMultipart(m.originalKey, m.uploadId).catch(() => undefined);
    await deleteObject("private", m.originalKey).catch(() => undefined);
    await db.media.delete({ where: { id: m.id } });
  }
  return { requeued: stuck.length, abandoned: abandoned.length };
}
