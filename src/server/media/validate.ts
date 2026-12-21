import { fileTypeFromBuffer } from "file-type";

/**
 * Upload validation by content (magic bytes), never by extension or client-supplied MIME type.
 * SVG is never accepted: it can carry scripts.
 */
export const ALLOWED = {
  IMAGE: ["image/jpeg", "image/png", "image/webp", "image/avif"],
  VIDEO: ["video/mp4", "video/webm", "video/quicktime"],
  DOCUMENT: ["application/pdf", "image/jpeg", "image/png"],
} as const;

export type SniffResult = { mime: string; ext: string } | null;

export async function sniff(bytes: Uint8Array): Promise<SniffResult> {
  const type = await fileTypeFromBuffer(bytes);
  return type ? { mime: type.mime, ext: type.ext } : null;
}

/** WebVTT has no magic number: validate the header line and that it is plain UTF-8 text. */
export function isWebVtt(bytes: Uint8Array): boolean {
  const head = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.slice(0, 64))
    .replace(/^\uFEFF/, "");
  if (!/^WEBVTT(\s|$)/.test(head)) return false;
  // Reject binary content (NUL bytes) anywhere in the first 64 KiB.
  return !bytes.slice(0, 65_536).includes(0);
}

export function isAllowed(kind: keyof typeof ALLOWED, mime: string): boolean {
  return (ALLOWED[kind] as readonly string[]).includes(mime);
}
