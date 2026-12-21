import "server-only";

import { type MediaMap, type RenderMedia, toRenderMedia } from "@/lib/media-variants";

import { db } from "../db";
import { publicUrl } from "../storage/s3";

/** Loads READY media for a document. Anything not ready (or unknown) is simply left out. */
export async function getMediaMap(ids: string[]): Promise<MediaMap> {
  if (ids.length === 0) return new Map();
  const rows = await db.media.findMany({
    where: { id: { in: ids }, status: "READY" },
    select: {
      id: true,
      kind: true,
      width: true,
      height: true,
      alt: true,
      blurDataUrl: true,
      variants: true,
    },
  });
  const map = new Map<string, RenderMedia>();
  for (const row of rows) {
    const media = toRenderMedia(row, publicUrl);
    if (media) map.set(row.id, media);
  }
  return map;
}
