import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { osloLocalToDate } from "@/lib/oslo-time";
import { param } from "@/lib/search-params";

export const AUDIT_PAGE_SIZE = 50;

export type AuditFilters = {
  action: string;
  actor: string;
  target: string;
  from: string;
  to: string;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function nextDay(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Filters from the query string. Dates are whole days in Oslo time (`to` is inclusive). */
export function auditWhere(f: AuditFilters): Prisma.AuditLogWhereInput {
  const createdAt: Prisma.DateTimeFilter = {};
  const from = DATE.test(f.from) ? osloLocalToDate(`${f.from}T00:00`) : null;
  // The next day's local midnight, so DST changes are handled by the conversion.
  const to = DATE.test(f.to) ? osloLocalToDate(`${nextDay(f.to)}T00:00`) : null;
  if (from) createdAt.gte = from;
  if (to) createdAt.lt = to;
  return {
    ...(f.action && { action: { startsWith: f.action } }),
    ...(f.actor && { actorEmail: { contains: f.actor, mode: "insensitive" } }),
    ...(f.target && {
      OR: [{ targetId: f.target }, { targetType: { equals: f.target, mode: "insensitive" } }],
    }),
    ...((createdAt.gte || createdAt.lt) && { createdAt }),
  };
}

export function auditFiltersFrom(
  get: (key: string) => string | string[] | undefined,
): AuditFilters {
  return {
    action: param(get("handling")),
    actor: param(get("aktor")),
    target: param(get("mal")),
    from: param(get("fra")),
    to: param(get("til")),
  };
}

export function auditQueryString(f: AuditFilters): string {
  const entries = Object.entries({
    handling: f.action,
    aktor: f.actor,
    mal: f.target,
    fra: f.from,
    til: f.to,
  }).filter(([, v]) => v);
  return new URLSearchParams(entries).toString();
}
