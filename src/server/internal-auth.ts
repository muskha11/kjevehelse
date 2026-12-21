import "server-only";

import { timingSafeEqual } from "node:crypto";

import { env } from "@/env";

/** Bearer check for /api/internal/* (worker and proxy → app). Constant-time comparison. */
export function isInternalRequest(request: Request): boolean {
  const expected = Buffer.from(`Bearer ${env.INTERNAL_API_SECRET}`);
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
