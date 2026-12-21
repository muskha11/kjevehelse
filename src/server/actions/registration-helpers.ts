import "server-only";

import { createHash, randomUUID } from "node:crypto";

import { env } from "@/env";
import { slugify } from "@/lib/slug";

import { db } from "../db";
import { isAllowed, sniff } from "../media/validate";
import { getSettings } from "../settings";
import { putPrivateObject } from "../storage/s3";

export class UploadRejectedError extends Error {
  constructor(public readonly messageKey: string) {
    super(messageKey);
    this.name = "UploadRejectedError";
  }
}

export async function uniqueProfileSlug(name: string): Promise<string> {
  const base = slugify(name) || "fagperson";
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? base : `${base}-${i + 1}`;
    const taken = await db.professionalProfile.findUnique({
      where: { slug: candidate },
      select: { userId: true },
    });
    if (!taken) return candidate;
  }
  return `${base}-${randomUUID().slice(0, 8)}`;
}

/**
 * Stores an optional verification document privately. Only admins can view it (signed URL).
 * With virus scanning enabled the file stays in SCANNING until the worker clears it.
 */
export async function storeProfessionalDocument(userId: string, file: File): Promise<void> {
  const { documentMaxMb } = await getSettings("uploads");
  if (file.size > documentMaxMb * 1024 * 1024)
    throw new UploadRejectedError("validation.fileTooLarge");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = await sniff(bytes);
  if (!type || !isAllowed("DOCUMENT", type.mime))
    throw new UploadRejectedError("validation.fileType");

  const key = `documents/${userId}/${randomUUID()}.${type.ext}`;
  await putPrivateObject(key, bytes, type.mime);

  const media = await db.media.create({
    data: {
      ownerId: userId,
      kind: "DOCUMENT",
      status: env.CLAMAV_ENABLED ? "SCANNING" : "READY",
      originalKey: key,
      originalName: file.name.slice(0, 200),
      mime: type.mime,
      size: BigInt(bytes.byteLength),
      sha256: createHash("sha256").update(bytes).digest("hex"),
    },
  });
  await db.professionalDocument.create({
    data: { profileId: userId, mediaId: media.id, label: file.name.slice(0, 200) },
  });
}
