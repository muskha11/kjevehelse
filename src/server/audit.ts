import "server-only";

import type { Prisma } from "@/generated/prisma/client";

import { db } from "./db";
import { getClientIp } from "./request";

/**
 * Append-only audit trail for sensitive actions. The table rejects UPDATE at the database level.
 * `before`/`after` must never contain secrets (passwords, tokens, 2FA secrets).
 */
export type AuditEntry = {
  actor: { id: string; email: string } | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  before?: unknown;
  after?: unknown;
};

const SECRET_KEYS = /password|secret|token|backupCodes/i;

function scrub(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  return JSON.parse(
    JSON.stringify(value, (k, v: unknown) =>
      SECRET_KEYS.test(k) ? "[redacted]" : typeof v === "bigint" ? v.toString() : v,
    ),
  ) as Prisma.InputJsonValue;
}

export async function audit(entry: AuditEntry, tx: Prisma.TransactionClient = db): Promise<void> {
  await tx.auditLog.create({
    data: {
      actorId: entry.actor?.id ?? null,
      actorEmail: entry.actor?.email ?? null,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId ?? null,
      before: scrub(entry.before),
      after: scrub(entry.after),
      ip: await getClientIp().catch(() => null),
    },
  });
}
