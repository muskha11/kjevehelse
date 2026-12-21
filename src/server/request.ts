import "server-only";

import { createHmac } from "node:crypto";

import { headers } from "next/headers";

import { env } from "@/env";

/**
 * Client IP as set by our reverse proxy. The proxy (Traefik/Caddy/Nginx) must overwrite
 * `x-real-ip` / `x-forwarded-for` so clients cannot spoof them (docs/DEPLOYMENT.md).
 */
export function clientIpFrom(h: Headers): string {
  const real = h.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "0.0.0.0";
}

export async function getClientIp(): Promise<string> {
  return clientIpFrom(await headers());
}

/** Keyed hash so rate-limit rows never contain raw IP addresses (data minimisation). */
export function hashIdentifier(value: string): string {
  return createHmac("sha256", env.BETTER_AUTH_SECRET)
    .update(value)
    .digest("base64url")
    .slice(0, 22);
}
