"use client";

import { DECLARED_TYPES, type UploadKind } from "./validation/upload";

/**
 * Browser side of the presigned upload flow. Uses XHR for progress events; multipart parts are
 * uploaded three at a time and each part is retried, so a flaky connection only repeats one part.
 */

export class UploadError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "UploadError";
  }
}

type Presign =
  | { mediaId: string; mode: "single"; url: string; headers: Record<string, string> }
  | { mediaId: string; mode: "multipart"; partSize: number; partCount: number };

async function api<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new UploadError(data.error ?? "server");
  return data as T;
}

function put(
  url: string,
  body: Blob,
  headers: Record<string, string>,
  onProgress: (loaded: number) => void,
  signal?: AbortSignal,
): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve(xhr.getResponseHeader("ETag"))
        : reject(new UploadError("storage"));
    xhr.onerror = () => reject(new UploadError("network"));
    xhr.onabort = () => reject(new UploadError("aborted"));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(body);
  });
}

async function withRetry<T>(fn: () => Promise<T>, signal?: AbortSignal, attempts = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (err) {
      if (
        signal?.aborted ||
        i >= attempts ||
        (err instanceof UploadError && err.code === "aborted")
      )
        throw err;
      await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
}

/** Some browsers report no type for .vtt and .mov; fall back to the extension. */
export function declaredType(file: File, kind: UploadKind): string | null {
  const byExt: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    avif: "image/avif",
    mp4: "video/mp4",
    webm: "video/webm",
    mov: "video/quicktime",
    vtt: "text/vtt",
  };
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const type = DECLARED_TYPES[kind].includes(file.type) ? file.type : byExt[ext];
  return type && DECLARED_TYPES[kind].includes(type) ? type : null;
}

export async function uploadFile(
  file: File,
  kind: UploadKind,
  options: { onProgress?: (fraction: number) => void; signal?: AbortSignal } = {},
): Promise<string> {
  const { onProgress, signal } = options;
  const contentType = declaredType(file, kind);
  if (!contentType) throw new UploadError("fileType");

  const plan = await api<Presign>(
    "/api/uploads/presign",
    { kind, name: file.name, size: file.size, contentType },
    signal,
  );
  const abort = () =>
    void api("/api/uploads/abort", { mediaId: plan.mediaId }).catch(() => undefined);

  try {
    if (plan.mode === "single") {
      await withRetry(
        () => put(plan.url, file, plan.headers, (l) => onProgress?.(l / file.size), signal),
        signal,
      );
      return (
        await api<{ mediaId: string }>("/api/uploads/complete", { mediaId: plan.mediaId }, signal)
      ).mediaId;
    }

    const loaded = new Map<number, number>();
    const report = () => onProgress?.([...loaded.values()].reduce((a, b) => a + b, 0) / file.size);
    const parts: { partNumber: number; etag: string }[] = [];
    const queue = Array.from({ length: plan.partCount }, (_, i) => i + 1);

    const workerLoop = async () => {
      for (let n = queue.shift(); n !== undefined; n = queue.shift()) {
        const partNumber = n;
        const blob = file.slice((partNumber - 1) * plan.partSize, partNumber * plan.partSize);
        const etag = await withRetry(async () => {
          const { urls } = await api<{ urls: { url: string }[] }>(
            "/api/uploads/parts",
            { mediaId: plan.mediaId, partNumbers: [partNumber] },
            signal,
          );
          const url = urls[0]?.url;
          if (!url) throw new UploadError("server");
          return put(
            url,
            blob,
            {},
            (l) => {
              loaded.set(partNumber, l);
              report();
            },
            signal,
          );
        }, signal);
        // The ETag header must be exposed by the bucket's CORS rules (README, "Browser uploads").
        if (!etag) throw new UploadError("storage");
        parts.push({ partNumber, etag });
      }
    };
    await Promise.all([workerLoop(), workerLoop(), workerLoop()]);
    return (
      await api<{ mediaId: string }>(
        "/api/uploads/complete",
        { mediaId: plan.mediaId, parts },
        signal,
      )
    ).mediaId;
  } catch (err) {
    if (!(err instanceof UploadError) || !["tooLarge", "fileType"].includes(err.code)) abort();
    throw err;
  }
}

export type MediaStatus = { status: string; error: string | null };

/** Polls a media item until the worker has finished with it. */
export async function waitForMedia<T extends MediaStatus>(
  mediaId: string,
  options: { signal?: AbortSignal; intervalMs?: number; timeoutMs?: number } = {},
): Promise<T> {
  const deadline = Date.now() + (options.timeoutMs ?? 30 * 60_000);
  for (;;) {
    const res = await fetch(`/api/media/${mediaId}`, { signal: options.signal, cache: "no-store" });
    if (!res.ok) throw new UploadError("server");
    const item = (await res.json()) as T;
    if (!["UPLOADING", "SCANNING", "PROCESSING"].includes(item.status)) return item;
    if (Date.now() > deadline) throw new UploadError("timeout");
    await new Promise((r) => setTimeout(r, options.intervalMs ?? 1500));
  }
}
