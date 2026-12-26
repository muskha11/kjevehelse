import { mediaVariantsSchema } from "@/lib/media-variants";
import { db } from "@/server/db";
import { getObjectBytes } from "@/server/storage/client";

const MAX_BYTES = 10 * 1024 * 1024;

/**
 * GET → subtitles for a video. Browsers only load <track> files from the page's own origin (the
 * public bucket is another one), so they are passed through here. The file is public anyway.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/captions/[id]">) {
  const { id } = await ctx.params;
  const media = await db.media.findUnique({
    where: { id },
    select: { kind: true, status: true, variants: true },
  });
  const variants = mediaVariantsSchema.safeParse(media?.variants ?? {});
  const key = variants.success ? variants.data.file : undefined;
  if (media?.kind !== "CAPTION" || media.status !== "READY" || !key)
    return new Response(null, { status: 404 });
  const bytes = await getObjectBytes("public", key, MAX_BYTES);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "text/vtt; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
