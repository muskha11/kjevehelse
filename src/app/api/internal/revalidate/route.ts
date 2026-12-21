import { timingSafeEqual } from "node:crypto";

import { revalidateTag } from "next/cache";
import { z } from "zod";

import { env } from "@/env";
import { TAGS } from "@/server/cache-tags";

/** Cache invalidation for processes outside the app (the worker). Bearer INTERNAL_API_SECRET. */

const bodySchema = z.object({
  tags: z
    .array(
      z
        .string()
        .regex(/^[a-z]+(:[A-Za-z0-9_-]+)?$/)
        .max(120),
    )
    .min(1)
    .max(20),
});
const KNOWN = new Set<string>(
  Object.values(TAGS).flatMap((t) => (typeof t === "string" ? [t] : [])),
);

function authorized(header: string | null): boolean {
  const expected = Buffer.from(`Bearer ${env.INTERNAL_API_SECRET}`);
  const given = Buffer.from(header ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function POST(request: Request): Promise<Response> {
  if (!authorized(request.headers.get("authorization"))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  // Only top-level tags or `kind:id` tags whose kind is a known tag factory.
  const tags = parsed.success
    ? parsed.data.tags.filter(
        (t) => KNOWN.has(t) || ["article", "page", "professional"].includes(t.split(":")[0]!),
      )
    : [];
  if (tags.length === 0) return Response.json({ error: "invalid" }, { status: 400 });
  for (const tag of tags) revalidateTag(tag, { expire: 0 });
  return Response.json({ revalidated: tags });
}
