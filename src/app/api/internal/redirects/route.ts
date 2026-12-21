import { unstable_cache } from "next/cache";
import { z } from "zod";

import { TAGS } from "@/server/cache-tags";
import { db } from "@/server/db";
import { isInternalRequest } from "@/server/internal-auth";

/** Redirect map for the proxy (GET) and hit counting (POST). Internal callers only. */

const loadRedirects = unstable_cache(
  async () =>
    db.redirect.findMany({ select: { fromPath: true, toPath: true, permanent: true }, take: 5000 }),
  ["redirect-map"],
  { tags: [TAGS.redirects], revalidate: 300 },
);

export async function GET(request: Request): Promise<Response> {
  if (!isInternalRequest(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
  return Response.json(
    { redirects: await loadRedirects() },
    { headers: { "cache-control": "no-store" } },
  );
}

const hitSchema = z.object({ fromPath: z.string().min(1).max(300) });

export async function POST(request: Request): Promise<Response> {
  if (!isInternalRequest(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const parsed = hitSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  await db.redirect.updateMany({
    where: { fromPath: parsed.data.fromPath },
    data: { hits: { increment: 1 } },
  });
  return new Response(null, { status: 204 });
}
