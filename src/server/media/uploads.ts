import "server-only";

import { randomUUID } from "node:crypto";

import type { z } from "zod";

import {
  cleanFileName,
  type completeSchema,
  MULTIPART_THRESHOLD,
  PART_SIZE,
  type presignSchema,
} from "@/lib/validation/upload";

import { isStaff, type SessionUser } from "../auth/session";
import { db } from "../db";
import { enqueueMediaProcessing } from "../jobs/enqueue";
import { authorize } from "../policy";
import { limitRequest, RateLimitError } from "../rate-limit";
import { getSettings } from "../settings";
import * as storage from "../storage/s3";
import { NotFoundError } from "../api";
import { maxBytesFor, MediaRejected } from "./limits";
import { isAllowed, isWebVtt, sniff } from "./validate";

/**
 * Browser uploads go straight to the private bucket with presigned requests; the app never
 * buffers them. Flow: presign → PUT (or multipart parts) → complete → worker pipeline.
 */

export type PresignResponse =
  | { mediaId: string; mode: "single"; url: string; headers: Record<string, string> }
  | { mediaId: string; mode: "multipart"; partSize: number; partCount: number };

async function usedBytes(ownerId: string): Promise<number> {
  const sum = await db.media.aggregate({
    where: { ownerId, status: { notIn: ["FAILED", "QUARANTINED"] } },
    _sum: { size: true },
  });
  return Number(sum._sum.size ?? 0n);
}

export async function createUpload(
  user: SessionUser,
  input: z.infer<typeof presignSchema>,
): Promise<PresignResponse> {
  authorize(user, { action: "media:upload" });
  const limit = await limitRequest("upload", user.id);
  if (!limit.ok) throw new RateLimitError(limit.resetAt);

  const limits = await getSettings("uploads");
  if (input.size > maxBytesFor(input.kind, limits)) throw new MediaRejected("tooLarge");
  // Staff manage site-wide media; the quota protects storage from individual accounts.
  if (
    !isStaff(user) &&
    (await usedBytes(user.id)) + input.size > limits.userQuotaMb * 1024 * 1024
  ) {
    throw new MediaRejected("quota");
  }

  const key = `uploads/${user.id}/${randomUUID()}`;
  const multipart = input.size > MULTIPART_THRESHOLD;
  const uploadId = multipart ? await storage.createMultipart(key, input.contentType) : null;
  const media = await db.media.create({
    data: {
      ownerId: user.id,
      kind: input.kind,
      status: "UPLOADING",
      originalKey: key,
      originalName: cleanFileName(input.name),
      mime: input.contentType,
      size: BigInt(input.size),
      uploadId,
    },
    select: { id: true },
  });

  if (multipart) {
    return {
      mediaId: media.id,
      mode: "multipart",
      partSize: PART_SIZE,
      partCount: Math.ceil(input.size / PART_SIZE),
    };
  }
  return {
    mediaId: media.id,
    mode: "single",
    url: await storage.presignPut(key, input.contentType, input.size),
    headers: { "Content-Type": input.contentType },
  };
}

async function ownUpload(user: SessionUser, mediaId: string) {
  const media = await db.media.findUnique({ where: { id: mediaId } });
  // Someone else's upload looks the same as a missing one.
  if (!media || media.ownerId !== user.id) throw new NotFoundError();
  return media;
}

export async function presignParts(user: SessionUser, mediaId: string, partNumbers: number[]) {
  const media = await ownUpload(user, mediaId);
  if (media.status !== "UPLOADING" || !media.uploadId) throw new NotFoundError();
  const maxPart = Math.ceil(Number(media.size) / PART_SIZE);
  if (partNumbers.some((n) => n > maxPart)) throw new MediaRejected("tooLarge");
  const uploadId = media.uploadId;
  return {
    urls: await Promise.all(
      partNumbers.map(async (partNumber) => ({
        partNumber,
        url: await storage.presignPart(media.originalKey, uploadId, partNumber),
      })),
    ),
  };
}

export async function completeUpload(user: SessionUser, input: z.infer<typeof completeSchema>) {
  const media = await ownUpload(user, input.mediaId);
  if (media.status !== "UPLOADING") return { mediaId: media.id, status: media.status };

  const reject = async (code: "tooLarge" | "fileType") => {
    await storage.deleteObject("private", media.originalKey).catch(() => undefined);
    await db.media.update({
      where: { id: media.id },
      data: { status: "FAILED", error: code, uploadId: null },
    });
    throw new MediaRejected(code);
  };

  if (media.uploadId) {
    if (!input.parts?.length) throw new MediaRejected("fileType");
    await storage.completeMultipart(
      media.originalKey,
      media.uploadId,
      input.parts.map((p) => ({ PartNumber: p.partNumber, ETag: p.etag })),
    );
  }

  // The stored object must be what was declared (multipart sizes are not signed per object).
  const head = await storage.headObject("private", media.originalKey).catch(() => null);
  if (!head || head.ContentLength !== Number(media.size)) return reject("tooLarge");

  // Cheap early rejection; the worker repeats this check before processing.
  const first = await storage.getObjectHead("private", media.originalKey, 4100);
  if (
    media.kind === "CAPTION"
      ? !isWebVtt(first)
      : !isAllowed(media.kind, (await sniff(first))?.mime ?? "")
  ) {
    return reject("fileType");
  }

  await db.media.update({ where: { id: media.id }, data: { status: "SCANNING", uploadId: null } });
  await enqueueMediaProcessing(media.id);
  return { mediaId: media.id, status: "SCANNING" as const };
}

export async function abortUpload(user: SessionUser, mediaId: string) {
  const media = await ownUpload(user, mediaId);
  if (media.status !== "UPLOADING") return;
  if (media.uploadId)
    await storage.abortMultipart(media.originalKey, media.uploadId).catch(() => undefined);
  await storage.deleteObject("private", media.originalKey).catch(() => undefined);
  await db.media.delete({ where: { id: media.id } });
}
