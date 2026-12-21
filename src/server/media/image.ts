import { createHash } from "node:crypto";

import sharp from "sharp";

/**
 * Image derivatives: EXIF-rotated, metadata stripped (sharp drops EXIF/GPS unless asked to keep
 * it), resized to a fixed ladder of widths in AVIF, WebP and JPEG, plus a tiny blurred placeholder.
 */
export const IMAGE_WIDTHS = [320, 640, 960, 1280, 1920] as const;
/** Refuse decompression bombs: 50 megapixels is far above any real photo upload. */
const MAX_PIXELS = 50_000_000;

export type ImageVariantOutput = {
  width: number;
  format: "avif" | "webp" | "jpeg";
  bytes: Buffer;
  hash: string;
};

export type ProcessedImage = {
  width: number;
  height: number;
  blurDataUrl: string;
  variants: ImageVariantOutput[];
};

export function targetWidths(sourceWidth: number): number[] {
  const widths: number[] = IMAGE_WIDTHS.filter((w) => w < sourceWidth);
  const largest = Math.min(sourceWidth, IMAGE_WIDTHS.at(-1) ?? sourceWidth);
  if (!widths.includes(largest)) widths.push(largest);
  return widths;
}

const contentHash = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex").slice(0, 12);

export async function processImage(input: Uint8Array): Promise<ProcessedImage> {
  const base = sharp(input, { limitInputPixels: MAX_PIXELS, failOn: "error" }).rotate();
  const { info } = await base.clone().toBuffer({ resolveWithObject: true });
  const width = info.width;
  const height = info.height;

  const variants: ImageVariantOutput[] = [];
  for (const w of targetWidths(width)) {
    const resized = base.clone().resize({ width: w, withoutEnlargement: true });
    const outputs: [ImageVariantOutput["format"], Promise<Buffer>][] = [
      ["avif", resized.clone().avif({ quality: 50, effort: 4 }).toBuffer()],
      ["webp", resized.clone().webp({ quality: 75 }).toBuffer()],
      [
        "jpeg",
        resized
          .clone()
          .flatten({ background: "#ffffff" })
          .jpeg({ quality: 80, mozjpeg: true })
          .toBuffer(),
      ],
    ];
    for (const [format, pending] of outputs) {
      const bytes = await pending;
      variants.push({ width: w, format, bytes, hash: contentHash(bytes) });
    }
  }

  const blur = await base.clone().resize({ width: 16 }).webp({ quality: 40 }).toBuffer();
  return {
    width,
    height,
    blurDataUrl: `data:image/webp;base64,${blur.toString("base64")}`,
    variants,
  };
}

/** Poster frames from ffmpeg go through the same stripping/encoding as uploads. */
export async function encodePoster(input: Uint8Array): Promise<Buffer> {
  return sharp(input, { limitInputPixels: MAX_PIXELS })
    .resize({ width: 1280, withoutEnlargement: true })
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();
}

export { contentHash };
