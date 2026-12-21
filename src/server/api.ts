import "server-only";

import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { env } from "@/env";

import { getCurrentUser, type SessionUser } from "./auth/session";
import { log } from "./log";
import { MediaRejected } from "./media/limits";
import { can, ForbiddenError } from "./policy";
import { RateLimitError } from "./rate-limit";

export class NotFoundError extends Error {
  constructor() {
    super("Not found");
    this.name = "NotFoundError";
  }
}

/**
 * Same-origin check for state-changing Route Handlers (Server Actions have this built in).
 * Browsers always send `Origin` on cross-origin and on same-origin POST/PUT/DELETE requests.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin !== null && origin === new URL(env.APP_URL).origin;
}

/**
 * Wraps a JSON Route Handler for signed-in users: origin check (non-GET), session, and a single
 * mapping from domain errors to HTTP status codes. Error bodies carry a code, never internals.
 */
export function userApi<C>(
  handler: (args: { request: Request; user: SessionUser; ctx: C }) => Promise<unknown>,
) {
  return async (request: Request, ctx: C): Promise<Response> => {
    if (request.method !== "GET" && !isSameOrigin(request)) {
      return NextResponse.json({ error: "origin" }, { status: 403 });
    }
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
    try {
      const body = await handler({ request, user, ctx });
      return NextResponse.json(body ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
    } catch (err) {
      if (err instanceof ForbiddenError)
        return NextResponse.json({ error: "forbidden" }, { status: 403 });
      if (err instanceof NotFoundError)
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      if (err instanceof ZodError) return NextResponse.json({ error: "invalid" }, { status: 400 });
      if (err instanceof MediaRejected)
        return NextResponse.json({ error: err.code }, { status: 422 });
      if (err instanceof RateLimitError) {
        const retry = Math.max(1, Math.ceil((err.resetAt.getTime() - Date.now()) / 1000));
        return NextResponse.json(
          { error: "rate_limited" },
          { status: 429, headers: { "Retry-After": String(retry) } },
        );
      }
      log.error({ err, path: new URL(request.url).pathname }, "api error");
      return NextResponse.json({ error: "server" }, { status: 500 });
    }
  };
}

/** Parses a JSON body, capped in size so a client cannot make us buffer megabytes of JSON. */
export async function readJson(request: Request, maxBytes = 64 * 1024): Promise<unknown> {
  const text = await request.text();
  if (text.length > maxBytes) throw new ZodError([]);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ZodError([]);
  }
}

/**
 * Staff-only file downloads (CSV exports) from route handlers: same session and policy as
 * admin pages, but answers 401/403 instead of redirecting.
 */
export async function staffDownload(
  action: Parameters<typeof can>[1],
  build: (user: SessionUser) => Promise<Response>,
): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!can(user, action)) return Response.json({ error: "forbidden" }, { status: 403 });
  return build(user);
}
