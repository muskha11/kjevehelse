import { revalidateTag } from "next/cache";
import { z } from "zod";

import { TAGS } from "@/server/cache-tags";
import { isInternalRequest } from "@/server/internal-auth";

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

export async function POST(request: Request): Promise<Response> {
  if (!isInternalRequest(request)) {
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
