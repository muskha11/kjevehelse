import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";

import type { PrismaClient } from "@/generated/prisma/client";
import type { MediaVariants } from "@/lib/media-variants";
import { resolveSettings } from "@/lib/settings";

import type { log as Logger } from "../log";
import * as storage from "../storage/client";
import { scanStream } from "./clamav";
import { encodePoster, processImage } from "./image";
import { publicPrefix } from "./keys";
import { maxBytesFor, type MediaError, MediaRejected } from "./limits";
import { isAllowed, isWebVtt, sniff } from "./validate";
import { extractPoster, probe, targetHeights, transcode } from "./video";

/**
 * The media pipeline, run by the worker for every upload:
 *   verify (size + magic bytes) → virus scan → derivatives → READY.
 * Originals never leave the private bucket; only derivatives (with metadata stripped) are public.
 */

export type PipelineDeps = {
  db: PrismaClient;
  log: typeof Logger;
  clamav: { enabled: boolean; host: string; port: number };
  ffmpeg: string;
};

const IMMUTABLE = "public, max-age=31536000, immutable";

export type PipelineResult = "ready" | "rejected" | "quarantined" | "skipped";

export async function processMedia(
  deps: PipelineDeps,
  mediaId: string,
  { finalAttempt }: { finalAttempt: boolean },
): Promise<PipelineResult> {
  const { db, log } = deps;
  const media = await db.media.findUnique({ where: { id: mediaId } });
  if (!media || (media.status !== "SCANNING" && media.status !== "PROCESSING")) return "skipped";

  const fail = async (code: MediaError) => {
    await db.media.update({ where: { id: media.id }, data: { status: "FAILED", error: code } });
  };

  try {
    const limits = resolveSettings(
      "uploads",
      (await db.siteSetting.findUnique({ where: { key: "uploads" } }))?.value ?? null,
    );
    const maxBytes = maxBytesFor(media.kind, limits);

    // 1. Verify what is actually stored, not what the browser claimed.
    const head = await storage.headObject("private", media.originalKey);
    const size = head.ContentLength ?? 0;
    if (size === 0 || size > maxBytes) throw new MediaRejected("tooLarge");
    const first = await storage.getObjectHead("private", media.originalKey, 64 * 1024);
    if (media.kind === "CAPTION") {
      if (!isWebVtt(first)) throw new MediaRejected("fileType");
    } else {
      const type = await sniff(first);
      if (!type || !isAllowed(media.kind, type.mime)) throw new MediaRejected("fileType");
    }

    // 2. Virus scan before any processing library touches the file.
    if (media.status === "SCANNING") {
      if (deps.clamav.enabled) {
        const result = await scanStream(
          await storage.getObjectStream("private", media.originalKey),
          deps.clamav,
        );
        if (!result.clean) {
          await storage.deleteObject("private", media.originalKey);
          await db.$transaction([
            db.media.update({
              where: { id: media.id },
              data: { status: "QUARANTINED", error: "virus" },
            }),
            db.auditLog.create({
              data: {
                action: "media.quarantined",
                targetType: "Media",
                targetId: media.id,
                after: { signature: result.signature, ownerId: media.ownerId },
              },
            }),
          ]);
          log.warn({ mediaId: media.id, signature: result.signature }, "upload quarantined");
          return "quarantined";
        }
      }
      await db.media.update({
        where: { id: media.id },
        data: { status: "PROCESSING", size: BigInt(size) },
      });
    }

    // 3. Derivatives.
    switch (media.kind) {
      case "IMAGE":
        await processImageMedia(deps, media.id, media.originalKey, maxBytes);
        break;
      case "VIDEO":
        await processVideoMedia(deps, media.id, media.originalKey);
        break;
      case "CAPTION":
        await processCaptionMedia(deps, media.id, media.originalKey, maxBytes);
        break;
      case "DOCUMENT":
        // Verification documents stay private; scanning was all they needed.
        await db.media.update({ where: { id: media.id }, data: { status: "READY", error: null } });
        break;
    }
    log.info({ mediaId: media.id, kind: media.kind }, "media ready");
    return "ready";
  } catch (err) {
    if (err instanceof MediaRejected) {
      await storage.deleteObject("private", media.originalKey).catch(() => undefined);
      await fail(err.code);
      log.info({ mediaId: media.id, code: err.code }, "upload rejected");
      return "rejected";
    }
    // Unsupported/corrupt input makes sharp/ffmpeg throw; after the last retry it is a failure.
    if (finalAttempt) {
      await storage.deletePrefix("public", publicPrefix(media.id)).catch(() => undefined);
      await fail("processing");
    }
    throw err;
  }
}

async function processImageMedia(deps: PipelineDeps, id: string, key: string, maxBytes: number) {
  const input = await storage.getObjectBytes("private", key, maxBytes);
  const result = await processImage(input);
  const images: NonNullable<MediaVariants["images"]> = [];
  for (const v of result.variants) {
    const outKey = `${publicPrefix(id)}${v.width}-${v.hash}.${v.format === "jpeg" ? "jpg" : v.format}`;
    await storage.putObject("public", outKey, v.bytes, `image/${v.format}`, IMMUTABLE);
    images.push({ width: v.width, format: v.format, key: outKey });
  }
  await deps.db.media.update({
    where: { id },
    data: {
      status: "READY",
      error: null,
      width: result.width,
      height: result.height,
      blurDataUrl: result.blurDataUrl,
      variants: { images } satisfies MediaVariants,
    },
  });
}

async function fileHash(file: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk as Buffer);
  return hash.digest("hex").slice(0, 12);
}

async function processVideoMedia(deps: PipelineDeps, id: string, key: string) {
  const dir = await mkdtemp(path.join(tmpdir(), "kh-video-"));
  try {
    const input = path.join(dir, "input");
    await pipeline(await storage.getObjectStream("private", key), createWriteStream(input));
    const info = await probe(deps.ffmpeg, input);

    const video: NonNullable<MediaVariants["video"]> = [];
    for (const height of targetHeights(info.height)) {
      const out = path.join(dir, `${height}.mp4`);
      await transcode(deps.ffmpeg, input, out, height, info.hasAudio);
      const outKey = `${publicPrefix(id)}${height}p-${await fileHash(out)}.mp4`;
      await storage.putObjectFile("public", outKey, out, "video/mp4", IMMUTABLE);
      video.push({ height, key: outKey });
    }

    const frame = path.join(dir, "poster.png");
    await extractPoster(deps.ffmpeg, input, frame, info.durationSec);
    const poster = await encodePoster(await readFile(frame));
    const posterKey = `${publicPrefix(id)}poster-${createHash("sha256").update(poster).digest("hex").slice(0, 12)}.jpg`;
    await storage.putObject("public", posterKey, poster, "image/jpeg", IMMUTABLE);

    await deps.db.media.update({
      where: { id },
      data: {
        status: "READY",
        error: null,
        width: info.width,
        height: info.height,
        durationSec: info.durationSec,
        variants: { video, poster: posterKey } satisfies MediaVariants,
      },
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function processCaptionMedia(deps: PipelineDeps, id: string, key: string, maxBytes: number) {
  const bytes = await storage.getObjectBytes("private", key, maxBytes);
  // Must be valid UTF-8 WebVTT all the way through, not only in the first bytes.
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new MediaRejected("fileType");
  }
  if (!isWebVtt(bytes) || bytes.includes(0)) throw new MediaRejected("fileType");
  const outKey = `${publicPrefix(id)}${createHash("sha256").update(bytes).digest("hex").slice(0, 12)}.vtt`;
  await storage.putObject("public", outKey, bytes, "text/vtt; charset=utf-8", IMMUTABLE);
  await deps.db.media.update({
    where: { id },
    data: { status: "READY", error: null, variants: { file: outKey } satisfies MediaVariants },
  });
}
