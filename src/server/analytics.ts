import "server-only";

import { headers } from "next/headers";
import { after } from "next/server";

import { db } from "./db";
import { log } from "./log";

const BOT =
  /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|curl|wget|python|axios|node-fetch/i;

/** Today's date in Oslo as a UTC midnight Date (the column is a plain DATE). */
function osloDay(now = new Date()): Date {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo" }).format(now);
  return new Date(`${ymd}T00:00:00Z`);
}

/**
 * Cookieless, aggregate page-view counting: one counter per path and day, nothing about
 * the visitor is stored. Runs after the response is sent. Prefetches and bots are skipped.
 */
export async function recordView(path: string, articleId?: string): Promise<void> {
  const h = await headers();
  const ua = h.get("user-agent") ?? "";
  if (!ua || BOT.test(ua) || h.get("next-router-prefetch") || h.get("purpose") === "prefetch")
    return;
  after(async () => {
    try {
      const date = osloDay();
      await db.dailyStat.upsert({
        where: { date_path: { date, path } },
        create: { date, path, count: 1 },
        update: { count: { increment: 1 } },
      });
      if (articleId)
        await db.article.update({
          where: { id: articleId },
          data: { viewCount: { increment: 1 } },
        });
    } catch (err) {
      log.warn({ err, path }, "view counter failed");
    }
  });
}
