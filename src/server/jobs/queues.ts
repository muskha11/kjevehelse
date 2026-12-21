import { z } from "zod";

/**
 * Background job queues (pg-boss, stored in the `pgboss` schema of the main database).
 * Shared by the app (which enqueues) and the worker (which processes). No `server-only`
 * guard so the worker can import it.
 */
export const QUEUES = {
  /** Scan an upload, then produce web variants (images, video) or publish it (captions). */
  mediaProcess: "media-process",
  /** Periodic: re-enqueue stuck media and remove abandoned uploads. */
  mediaSweep: "media-sweep",
  /** Periodic: publish approved articles whose scheduled time has passed. */
  articlesPublishDue: "articles-publish-due",
  /** Daily: data retention (see worker/maintenance.ts). */
  maintenanceDaily: "maintenance-daily",
} as const;

export const mediaProcessSchema = z.object({ mediaId: z.string().min(1) });
export type MediaProcessJob = z.infer<typeof mediaProcessSchema>;

/** Attempts per media job (first run + retries) before the media is marked FAILED. */
export const MEDIA_JOB_RETRY_LIMIT = 2;
