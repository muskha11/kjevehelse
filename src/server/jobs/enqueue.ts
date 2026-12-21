import "server-only";

import { PgBoss } from "pg-boss";

import { env } from "@/env";

import { log } from "../log";
import { MEDIA_JOB_RETRY_LIMIT, QUEUES } from "./queues";

/**
 * Producer-side pg-boss instance for the app. It does not run maintenance or schedules (the
 * worker does) and is created once per process (kept on globalThis across dev reloads).
 */
const g = globalThis as unknown as { __khBoss?: Promise<PgBoss> };

function boss(): Promise<PgBoss> {
  g.__khBoss ??= (async () => {
    const b = new PgBoss({
      connectionString: env.DATABASE_URL,
      max: 2,
      supervise: false,
      schedule: false,
      application_name: "kjevehelse-app-jobs",
    });
    b.on("error", (err) => log.error({ err }, "pg-boss error (app)"));
    await b.start();
    await b.createQueue(QUEUES.mediaProcess, {
      retryLimit: MEDIA_JOB_RETRY_LIMIT,
      retryDelay: 30,
      retryBackoff: true,
      expireInSeconds: 60 * 60,
    });
    return b;
  })().catch((err: unknown) => {
    g.__khBoss = undefined;
    throw err;
  });
  return g.__khBoss;
}

/**
 * Queues processing for an upload. Never throws: if the queue is unavailable the media stays in
 * SCANNING and the worker's periodic sweep picks it up.
 */
export async function enqueueMediaProcessing(mediaId: string): Promise<void> {
  try {
    const b = await boss();
    await b.send(QUEUES.mediaProcess, { mediaId }, { singletonKey: mediaId });
  } catch (err) {
    log.warn({ err, mediaId }, "could not enqueue media job; sweep will retry");
  }
}
