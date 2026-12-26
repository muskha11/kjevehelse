/**
 * Background worker: media pipeline (scan → derivatives), upload housekeeping and scheduled
 * article publishing.
 * Run with `npm run worker` (or `worker:dev` to restart on changes).
 */
import "dotenv/config";

import { PgBoss } from "pg-boss";

import { env } from "@/env";
import { MEDIA_JOB_RETRY_LIMIT, mediaProcessSchema, QUEUES } from "@/server/jobs/queues";
import { log as baseLog } from "@/server/log";
import { processMedia } from "@/server/media/pipeline";
import { createPrismaClient } from "@/server/db-client";
import * as storage from "@/server/storage/client";

import { flushErrorReporting, initErrorReporting, reportError } from "@/server/observability";

import { dailyMaintenance } from "./maintenance";
import { publishDueArticles } from "./scheduled";
import { sweepMedia } from "./sweep";

const log = baseLog.child({ component: "worker" });
const db = createPrismaClient(env.DATABASE_URL);
const deps = {
  db,
  log,
  clamav: { enabled: env.CLAMAV_ENABLED, host: env.CLAMAV_HOST, port: env.CLAMAV_PORT },
  ffmpeg: env.FFMPEG_PATH,
};

const appUrl = env.INTERNAL_APP_URL ?? env.APP_URL;

async function revalidate(tags: string[]): Promise<void> {
  const res = await fetch(`${appUrl}/api/internal/revalidate`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.INTERNAL_API_SECRET}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ tags }),
    signal: AbortSignal.timeout(10_000),
  }).catch((err: unknown) => {
    // Cached pages expire on their own within the hour; log and carry on.
    log.error({ err }, "revalidate request failed");
    return null;
  });
  if (res && !res.ok) log.error({ status: res.status }, "revalidate request rejected");
}

/** Reports a failed job to error tracking and rethrows so pg-boss records the failure and retries. */
function reported<H extends (...args: never[]) => Promise<unknown>>(queue: string, handler: H): H {
  return (async (...args: Parameters<H>) => {
    try {
      return await handler(...args);
    } catch (err) {
      reportError(err, { where: "job", queue });
      throw err;
    }
  }) as H;
}

async function main(): Promise<void> {
  initErrorReporting("worker");
  const boss = new PgBoss({
    connectionString: env.DATABASE_URL,
    application_name: "kjevehelse-worker",
  });
  boss.on("error", (err) => {
    log.error({ err }, "pg-boss error");
    reportError(err, { where: "pg-boss" });
  });
  await boss.start();

  await boss.createQueue(QUEUES.mediaProcess, {
    retryLimit: MEDIA_JOB_RETRY_LIMIT,
    retryDelay: 30,
    retryBackoff: true,
    expireInSeconds: 60 * 60,
  });
  await boss.createQueue(QUEUES.mediaSweep, { retryLimit: 0 });

  await boss.work(
    QUEUES.mediaProcess,
    { localConcurrency: 2 },
    reported(QUEUES.mediaProcess, async ([job]) => {
      if (!job) return;
      const { mediaId } = mediaProcessSchema.parse(job.data);
      const result = await processMedia(deps, mediaId, {
        finalAttempt: job.retryCount >= MEDIA_JOB_RETRY_LIMIT,
      });
      return { result };
    }),
  );

  await boss.work(
    QUEUES.mediaSweep,
    reported(QUEUES.mediaSweep, async () => {
      const stats = await sweepMedia(db, async (mediaId) => {
        await boss.send(QUEUES.mediaProcess, { mediaId }, { singletonKey: mediaId });
      });
      if (stats.requeued || stats.abandoned) log.info(stats, "media sweep");
    }),
  );
  await boss.schedule(QUEUES.mediaSweep, "*/5 * * * *");
  // Run once at start so media left over from downtime is picked up immediately.
  await boss.send(QUEUES.mediaSweep, {});

  await boss.createQueue(QUEUES.articlesPublishDue, { retryLimit: 0, expireInSeconds: 300 });
  await boss.work(
    QUEUES.articlesPublishDue,
    reported(QUEUES.articlesPublishDue, async () => {
      await publishDueArticles({ db, appUrl: env.APP_URL, revalidate, log });
    }),
  );
  await boss.schedule(QUEUES.articlesPublishDue, "* * * * *");

  await boss.createQueue(QUEUES.maintenanceDaily, { retryLimit: 2, retryDelay: 600 });
  await boss.work(
    QUEUES.maintenanceDaily,
    reported(QUEUES.maintenanceDaily, async () => {
      log.info(await dailyMaintenance(db, storage), "daily maintenance");
    }),
  );
  // 03:15 Norwegian time (pg-boss cron defaults to UTC).
  await boss.schedule(QUEUES.maintenanceDaily, "15 3 * * *", {}, { tz: "Europe/Oslo" });

  log.info({ clamav: env.CLAMAV_ENABLED }, "worker started");

  const shutdown = async (signal: string) => {
    log.info({ signal }, "worker stopping");
    await boss.stop({ graceful: true, timeout: 30_000 });
    await db.$disconnect();
    await flushErrorReporting();
    process.exit(0);
  };
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((err: unknown) => {
  log.fatal({ err }, "worker failed to start");
  reportError(err, { where: "worker-start" });
  void flushErrorReporting().finally(() => process.exit(1));
});
