import { z } from "zod";

/** Kinds that editors and professionals upload in the browser (documents go through registration). */
export const UPLOAD_KINDS = ["IMAGE", "VIDEO", "CAPTION"] as const;
export type UploadKind = (typeof UPLOAD_KINDS)[number];

/** Declared types the browser may send for each kind. The worker re-checks the real content. */
export const DECLARED_TYPES: Record<UploadKind, readonly string[]> = {
  IMAGE: ["image/jpeg", "image/png", "image/webp", "image/avif"],
  VIDEO: ["video/mp4", "video/webm", "video/quicktime"],
  CAPTION: ["text/vtt"],
};

export const ACCEPT: Record<UploadKind, string> = {
  IMAGE: ".jpg,.jpeg,.png,.webp,.avif,image/jpeg,image/png,image/webp,image/avif",
  VIDEO: ".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime",
  CAPTION: ".vtt,text/vtt",
};

/** Above this size uploads go in parts, so a dropped connection only repeats one part. */
export const MULTIPART_THRESHOLD = 32 * 1024 * 1024;
export const PART_SIZE = 16 * 1024 * 1024;

export const presignSchema = z
  .object({
    kind: z.enum(UPLOAD_KINDS),
    name: z.string().min(1).max(255),
    size: z.number().int().positive(),
    contentType: z.string().max(100),
  })
  .refine((v) => DECLARED_TYPES[v.kind].includes(v.contentType), { path: ["contentType"] });

export const partsSchema = z.object({
  mediaId: z.string().min(1).max(40),
  partNumbers: z.array(z.number().int().min(1).max(10_000)).min(1).max(100),
});

export const completeSchema = z.object({
  mediaId: z.string().min(1).max(40),
  parts: z
    .array(
      z.object({
        partNumber: z.number().int().min(1).max(10_000),
        etag: z.string().min(1).max(200),
      }),
    )
    .max(10_000)
    .optional(),
});

export const mediaIdSchema = z.object({ mediaId: z.string().min(1).max(40) });

/** Strips paths and control characters from a client file name (kept for display only). */
export function cleanFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  return (
    base
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 200) || "fil"
  );
}
