/**
 * Background worker: media pipeline (scan → derivatives) and periodic upload housekeeping.
 * Run with `npm run worker` (or `worker:dev` to restart on changes).
 */
import "dotenv/config";

import { PgBoss } from "pg-boss";

import { env } from "@/env";
import { MEDIA_JOB_RETRY_LIMIT, mediaProcessSchema, QUEUES } from "@/server/jobs/queues";
import { log as baseLog } from "@/server/log";
import { processMedia } from "@/server/media/pipeline";
import { createPrismaClient } from "@/server/db-client";

import { sweepMedia } from "./sweep";

const log = baseLog.child({ component: "worker" });
const db = createPrismaClient(env.DATABASE_URL);
const deps = {
  db,
  log,
  clamav: { enabled: env.CLAMAV_ENABLED, host: env.CLAMAV_HOST, port: env.CLAMAV_PORT },
  ffmpeg: env.FFMPEG_PATH,
};

async function main(): Promise<void> {
  const boss = new PgBoss({
    connectionString: env.DATABASE_URL,
    application_name: "kjevehelse-worker",
  });
  boss.on("error", (err) => log.error({ err }, "pg-boss error"));
  await boss.start();

  await boss.createQueue(QUEUES.mediaProcess, {
    retryLimit: MEDIA_JOB_RETRY_LIMIT,
    retryDelay: 30,
    retryBackoff: true,
    expireInSeconds: 60 * 60,
  });
  await boss.createQueue(QUEUES.mediaSweep, { retryLimit: 0 });

  await boss.work(QUEUES.mediaProcess, { localConcurrency: 2 }, async ([job]) => {
    if (!job) return;
    const { mediaId } = mediaProcessSchema.parse(job.data);
    const result = await processMedia(deps, mediaId, {
      finalAttempt: job.retryCount >= MEDIA_JOB_RETRY_LIMIT,
    });
    return { result };
  });

  await boss.work(QUEUES.mediaSweep, async () => {
    const stats = await sweepMedia(db, async (mediaId) => {
      await boss.send(QUEUES.mediaProcess, { mediaId }, { singletonKey: mediaId });
    });
    if (stats.requeued || stats.abandoned) log.info(stats, "media sweep");
  });
  await boss.schedule(QUEUES.mediaSweep, "*/5 * * * *");
  // Run once at start so media left over from downtime is picked up immediately.
  await boss.send(QUEUES.mediaSweep, {});

  log.info({ clamav: env.CLAMAV_ENABLED }, "worker started");

  const shutdown = async (signal: string) => {
    log.info({ signal }, "worker stopping");
    await boss.stop({ graceful: true, timeout: 30_000 });
    await db.$disconnect();
    process.exit(0);
  };
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((err: unknown) => {
  log.fatal({ err }, "worker failed to start");
  process.exit(1);
});
