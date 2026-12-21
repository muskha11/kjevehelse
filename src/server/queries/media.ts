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

const itemSelect = {
  id: true,
  ownerId: true,
  kind: true,
  status: true,
  error: true,
  originalName: true,
  alt: true,
  width: true,
  height: true,
  durationSec: true,
  size: true,
  createdAt: true,
  blurDataUrl: true,
  variants: true,
  owner: { select: { name: true } },
  _count: { select: { usages: true } },
} as const;

type ItemRow = {
  id: string;
  ownerId: string;
  kind: "IMAGE" | "VIDEO" | "CAPTION" | "DOCUMENT";
  status: string;
  error: string | null;
  originalName: string;
  alt: string | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  size: bigint;
  createdAt: Date;
  blurDataUrl: string | null;
  variants: unknown;
  owner: { name: string };
  _count: { usages: number };
};

/** A media item as the library and the editor see it (JSON-safe). */
export type MediaItem = Omit<
  ItemRow,
  "size" | "createdAt" | "variants" | "blurDataUrl" | "owner" | "_count"
> & {
  size: number;
  createdAt: string;
  ownerName: string;
  usageCount: number;
  preview: RenderMedia | null;
};

function toItem(row: ItemRow): MediaItem {
  const { size, createdAt, variants, blurDataUrl, owner, _count, ...rest } = row;
  return {
    ...rest,
    size: Number(size),
    createdAt: createdAt.toISOString(),
    ownerName: owner.name,
    usageCount: _count.usages,
    preview:
      row.status === "READY" ? toRenderMedia({ ...row, variants, blurDataUrl }, publicUrl) : null,
  };
}

export async function getMediaForOwner(id: string): Promise<MediaItem | null> {
  const row = await db.media.findUnique({ where: { id }, select: itemSelect });
  return row ? toItem(row) : null;
}

export const MEDIA_PAGE_SIZE = 24;

/** Library listing. `ownerId` null means every owner (staff view). Documents are never listed. */
export async function listMedia(options: {
  ownerId: string | null;
  kind?: "IMAGE" | "VIDEO" | "CAPTION";
  q?: string;
  page?: number;
  readyOnly?: boolean;
}): Promise<{ items: MediaItem[]; total: number; pageCount: number }> {
  const page = Math.max(1, options.page ?? 1);
  const where = {
    kind: options.kind ?? {
      in: ["IMAGE", "VIDEO", "CAPTION"] as ("IMAGE" | "VIDEO" | "CAPTION")[],
    },
    status: options.readyOnly ? ("READY" as const) : { not: "UPLOADING" as const },
    ...(options.ownerId ? { ownerId: options.ownerId } : {}),
    ...(options.q
      ? {
          OR: [
            { originalName: { contains: options.q, mode: "insensitive" as const } },
            { alt: { contains: options.q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    db.media.findMany({
      where,
      select: itemSelect,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * MEDIA_PAGE_SIZE,
      take: MEDIA_PAGE_SIZE,
    }),
    db.media.count({ where }),
  ]);
  return {
    items: rows.map(toItem),
    total,
    pageCount: Math.max(1, Math.ceil(total / MEDIA_PAGE_SIZE)),
  };
}
