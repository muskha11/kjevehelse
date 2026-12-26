import { z } from "zod";

/**
 * Shape of `Media.variants`, written by the media worker (phase 4) and read by the
 * renderer. All keys point into the public bucket.
 */
export const mediaVariantsSchema = z
  .object({
    images: z
      .array(
        z.object({
          width: z.number().int().positive(),
          format: z.enum(["avif", "webp", "jpeg"]),
          key: z.string().min(1),
        }),
      )
      .optional(),
    video: z
      .array(z.object({ height: z.number().int().positive(), key: z.string().min(1) }))
      .optional(),
    poster: z.string().min(1).optional(),
    /** Public copy of a caption (WebVTT) file. */
    file: z.string().min(1).optional(),
  })
  .strip();

export type MediaVariants = z.infer<typeof mediaVariantsSchema>;

export type RenderImage = {
  kind: "IMAGE";
  width: number;
  height: number;
  alt: string;
  blurDataUrl: string | null;
  sources: { type: string; srcSet: string }[];
  src: string;
};
export type RenderVideo = {
  kind: "VIDEO";
  sources: { src: string; type: string; height: number }[];
  poster: string | null;
};
export type RenderCaptions = { kind: "CAPTION"; src: string };
export type RenderMedia = RenderImage | RenderVideo | RenderCaptions;
export type MediaMap = ReadonlyMap<string, RenderMedia>;

const MIME = { avif: "image/avif", webp: "image/webp", jpeg: "image/jpeg" } as const;

/** Turns stored variants into what the renderer needs. Returns null when nothing is usable. */
export function toRenderMedia(
  media: {
    id: string;
    kind: "IMAGE" | "VIDEO" | "CAPTION" | "DOCUMENT";
    width: number | null;
    height: number | null;
    alt: string | null;
    blurDataUrl: string | null;
    variants: unknown;
  },
  url: (key: string) => string,
): RenderMedia | null {
  const parsed = mediaVariantsSchema.safeParse(media.variants ?? {});
  if (!parsed.success) return null;
  const v = parsed.data;
  if (media.kind === "IMAGE") {
    const images = [...(v.images ?? [])].sort((a, b) => a.width - b.width);
    const jpeg = images.filter((i) => i.format === "jpeg");
    const fallback = jpeg.at(-1) ?? images.at(-1);
    if (!fallback || !media.width || !media.height) return null;
    const sources: { type: string; srcSet: string }[] = [];
    for (const format of ["avif", "webp", "jpeg"] as const) {
      const set = images.filter((i) => i.format === format);
      // A single JPEG is already the <img> fallback; a <source> would add nothing.
      if (set.length === 0 || (format === "jpeg" && set.length < 2)) continue;
      sources.push({
        type: MIME[format],
        srcSet: set.map((i) => `${url(i.key)} ${i.width}w`).join(", "),
      });
    }
    return {
      kind: "IMAGE",
      width: media.width,
      height: media.height,
      alt: media.alt ?? "",
      blurDataUrl: media.blurDataUrl,
      sources,
      src: url(fallback.key),
    };
  }
  if (media.kind === "VIDEO") {
    const video = [...(v.video ?? [])].sort((a, b) => b.height - a.height);
    if (video.length === 0) return null;
    return {
      kind: "VIDEO",
      sources: video.map((s) => ({ src: url(s.key), type: "video/mp4", height: s.height })),
      poster: v.poster ? url(v.poster) : null,
    };
  }
  // Same origin on purpose: browsers refuse <track> files from the storage domain.
  if (media.kind === "CAPTION" && v.file)
    return { kind: "CAPTION", src: `/api/captions/${media.id}` };
  return null;
}
