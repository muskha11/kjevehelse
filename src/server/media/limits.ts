import type { MediaKind } from "@/generated/prisma/enums";
import type { UploadSettings } from "@/lib/settings";

/** Largest accepted original per media kind, from the admin-editable upload settings. */
export function maxBytesFor(kind: MediaKind, limits: UploadSettings): number {
  switch (kind) {
    case "IMAGE":
      return limits.imageMaxMb * 1024 * 1024;
    case "VIDEO":
      return limits.videoMaxMb * 1024 * 1024;
    case "CAPTION":
      return limits.captionMaxKb * 1024;
    case "DOCUMENT":
      return limits.documentMaxMb * 1024 * 1024;
  }
}

/** Why an upload was refused or failed. Stored on Media.error and translated in the UI. */
export const MEDIA_ERRORS = ["tooLarge", "fileType", "quota", "virus", "processing"] as const;
export type MediaError = (typeof MEDIA_ERRORS)[number];

export class MediaRejected extends Error {
  constructor(readonly code: MediaError) {
    super(code);
    this.name = "MediaRejected";
  }
}
