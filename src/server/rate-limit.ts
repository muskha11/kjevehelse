import "server-only";

import { db } from "./db";
import { getClientIp, hashIdentifier } from "./request";

/**
 * Fixed-window rate limiter on Postgres. One atomic upsert per check; expired rows are
 * removed by the hourly cleanup job. Keys contain only hashed identifiers. Prisma stores timestamps
 * as UTC, so the SQL must use UTC too, whatever the database's time zone is.
 */

export type LimitRule = { limit: number; windowSec: number };

export const LIMITS = {
  login: { limit: 10, windowSec: 15 * 60 },
  register: { limit: 5, windowSec: 60 * 60 },
  passwordReset: { limit: 5, windowSec: 60 * 60 },
  verifyResend: { limit: 5, windowSec: 60 * 60 },
  twoFactor: { limit: 10, windowSec: 15 * 60 },
  contact: { limit: 5, windowSec: 60 * 60 },
  feedback: { limit: 30, windowSec: 60 * 60 },
  search: { limit: 120, windowSec: 60 },
  mcp: { limit: 120, windowSec: 60 },
  upload: { limit: 120, windowSec: 60 * 60 },
  referenceLookup: { limit: 60, windowSec: 60 * 60 },
  accountExport: { limit: 5, windowSec: 60 * 60 },
  accountDelete: { limit: 5, windowSec: 15 * 60 },
} as const satisfies Record<string, LimitRule>;

export type LimitName = keyof typeof LIMITS;

export type LimitResult = { ok: boolean; remaining: number; resetAt: Date };

export async function consume(key: string, rule: LimitRule): Promise<LimitResult> {
  const rows = await db.$queryRaw<{ count: number; resetAt: Date }[]>`
    INSERT INTO rate_limit (key, count, "resetAt")
    VALUES (${key}, 1, (now() AT TIME ZONE 'UTC') + make_interval(secs => ${rule.windowSec}))
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limit."resetAt" <= (now() AT TIME ZONE 'UTC') THEN 1 ELSE rate_limit.count + 1 END,
      "resetAt" = CASE WHEN rate_limit."resetAt" <= (now() AT TIME ZONE 'UTC')
        THEN (now() AT TIME ZONE 'UTC') + make_interval(secs => ${rule.windowSec}) ELSE rate_limit."resetAt" END
    RETURNING count, "resetAt"`;
  const row = rows[0];
  if (!row) return { ok: true, remaining: rule.limit, resetAt: new Date() };
  return {
    ok: row.count <= rule.limit,
    remaining: Math.max(0, rule.limit - row.count),
    resetAt: row.resetAt,
  };
}

/**
 * Checks a named limit for the current request's IP, optionally combined with a subject
 * (e.g. an email address) so one attacker cannot lock out a victim from everywhere.
 */
export async function limitRequest(name: LimitName, subject?: string): Promise<LimitResult> {
  const ip = await getClientIp();
  const ipResult = await consume(`${name}:ip:${hashIdentifier(ip)}`, LIMITS[name]);
  if (!subject || !ipResult.ok) return ipResult;
  return consume(`${name}:sub:${hashIdentifier(subject.toLowerCase())}`, LIMITS[name]);
}

export class RateLimitError extends Error {
  constructor(public readonly resetAt: Date) {
    super("Rate limited");
    this.name = "RateLimitError";
  }
}
