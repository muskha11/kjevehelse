"use client";

import { Check, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UploadError, uploadFile, waitForMedia } from "@/lib/upload-client";
import { cn } from "@/lib/utils";
import { ACCEPT, type UploadKind } from "@/lib/validation/upload";
import type { MediaItem } from "@/server/queries/media";

/**
 * Lists the user's ready media of one kind, with search and in-place upload. Selection is
 * controlled by the parent (single or multiple).
 */
export function MediaPicker({
  kind,
  selected,
  onToggle,
  onUploaded,
}: {
  kind: UploadKind;
  selected: readonly string[];
  onToggle: (item: MediaItem) => void;
  onUploaded?: (item: MediaItem) => void;
}) {
  const t = useTranslations("editor.picker");
  const te = useTranslations("editor.uploadErrors");
  const [items, setItems] = useState<MediaItem[]>([]);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(
    async (query: string, p: number) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          kind,
          page: String(p),
          ...(query ? { q: query } : {}),
        });
        const res = await fetch(`/api/media?${params}`, { cache: "no-store" });
        if (!res.ok) throw new Error();
        const data = (await res.json()) as { items: MediaItem[]; pageCount: number };
        setItems((prev) => (p === 1 ? data.items : [...prev, ...data.items]));
        setPageCount(data.pageCount);
        setError(null);
      } catch {
        setError(t("error"));
      } finally {
        setLoading(false);
      }
    },
    [kind, t],
  );

  useEffect(() => {
    const id = setTimeout(() => void load(q, 1), q ? 300 : 0);
    return () => clearTimeout(id);
  }, [q, load]);

  useEffect(() => () => abort.current?.abort(), []);

  async function upload(file: File) {
    abort.current = new AbortController();
    setError(null);
    setProgress(0);
    try {
      const id = await uploadFile(file, kind, {
        onProgress: setProgress,
        signal: abort.current.signal,
      });
      setProgress(1);
      const item = await waitForMedia<MediaItem>(id, { signal: abort.current.signal });
      if (item.status !== "READY") throw new UploadError(item.error ?? "processing");
      setItems((prev) => [item, ...prev]);
      onUploaded?.(item);
      onToggle(item);
    } catch (err) {
      const code = err instanceof UploadError ? err.code : "server";
      setError(te.has(code as never) ? te(code as never) : te("server"));
    } finally {
      setProgress(null);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <label htmlFor={`picker-search-${kind}`} className="sr-only">
            {t("search")}
          </label>
          <Input
            id={`picker-search-${kind}`}
            type="search"
            placeholder={t("search")}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <input
          ref={fileInput}
          type="file"
          accept={ACCEPT[kind]}
          className="sr-only"
          id={`picker-upload-${kind}`}
          tabIndex={-1}
          aria-label={t("upload")}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
          }}
        />
        {progress === null ? (
          <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}>
            <Upload aria-hidden />
            {t("upload")}
          </Button>
        ) : (
          <Button type="button" variant="ghost" onClick={() => abort.current?.abort()}>
            {te("cancel")}
          </Button>
        )}
      </div>
      <p role="status" aria-live="polite" className="mb-2 text-sm">
        {progress !== null &&
          (progress < 1
            ? t("uploading", { percent: Math.round(progress * 100) })
            : t("processing"))}
      </p>
      {progress !== null && (
        <progress className="mb-3 h-2 w-full" max={1} value={progress < 1 ? progress : undefined} />
      )}
      {error && (
        <p role="alert" className="mb-3 text-sm font-medium text-danger-foreground">
          {error}
        </p>
      )}
      {!loading && items.length === 0 && !error && (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      )}
      <ul
        className={cn(
          "grid gap-2",
          kind === "IMAGE" ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-1",
        )}
      >
        {items.map((item) => {
          const isSelected = selected.includes(item.id);
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => onToggle(item)}
                className={cn(
                  "relative flex w-full items-center gap-2 overflow-hidden rounded-lg border-2 p-1 text-left text-sm hover:bg-muted",
                  isSelected ? "border-primary" : "border-border",
                )}
              >
                {item.preview?.kind === "IMAGE" ? (
                  // eslint-disable-next-line @next/next/no-img-element -- small preview of a public derivative
                  <img
                    src={item.preview.src}
                    alt=""
                    className="aspect-square w-full rounded object-cover"
                  />
                ) : item.preview?.kind === "VIDEO" && item.preview.poster ? (
                  // eslint-disable-next-line @next/next/no-img-element -- poster preview
                  <img
                    src={item.preview.poster}
                    alt=""
                    className="h-12 w-20 rounded object-cover"
                  />
                ) : null}
                <span className={kind === "IMAGE" ? "sr-only" : "truncate"}>
                  {item.originalName}
                </span>
                {isSelected && (
                  <span className="absolute top-1 right-1 rounded-full bg-primary p-0.5 text-primary-foreground">
                    <Check aria-hidden className="size-4" />
                    <span className="sr-only">{t("selected")}</span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {page < pageCount && (
        <Button
          type="button"
          variant="outline"
          className="mt-3"
          disabled={loading}
          onClick={() => {
            const next = page + 1;
            setPage(next);
            void load(q, next);
          }}
        >
          {t("loadMore")}
        </Button>
      )}
    </div>
  );
}
