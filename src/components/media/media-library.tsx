"use client";

import { Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UploadError, uploadFile, waitForMedia } from "@/lib/upload-client";
import { type UploadKind } from "@/lib/validation/upload";
import { deleteMediaAction, updateMediaAltAction } from "@/server/actions/media";
import type { MediaItem } from "@/server/queries/media";

type QueueEntry = {
  id: string;
  name: string;
  progress: number;
  state: "uploading" | "processing" | "done" | "error";
  error?: string;
};

function kindOf(file: File): UploadKind | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (file.type.startsWith("image/") || ["jpg", "jpeg", "png", "webp", "avif"].includes(ext))
    return "IMAGE";
  if (file.type.startsWith("video/") || ["mp4", "webm", "mov"].includes(ext)) return "VIDEO";
  if (ext === "vtt" || file.type === "text/vtt") return "CAPTION";
  return null;
}

export function MediaLibrary({
  items,
  quota,
  showOwner,
}: {
  items: MediaItem[];
  quota: { used: number; total: number } | null;
  showOwner: boolean;
}) {
  const t = useTranslations("mediaLibrary");
  const te = useTranslations("editor.uploadErrors");
  const tc = useTranslations("common");
  const format = useFormatter();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [toDelete, setToDelete] = useState<MediaItem | null>(null);
  const [pending, startTransition] = useTransition();

  const bytes = (n: number) =>
    n >= 1024 ** 3
      ? `${format.number(n / 1024 ** 3, { maximumFractionDigits: 1 })} GB`
      : n >= 1024 ** 2
        ? `${format.number(n / 1024 ** 2, { maximumFractionDigits: 1 })} MB`
        : `${format.number(n === 0 ? 0 : Math.max(1, Math.round(n / 1024)))} kB`;
  const errorText = (code: string) => (te.has(code as never) ? te(code as never) : te("server"));
  const patch = (id: string, p: Partial<QueueEntry>) =>
    setQueue((q) => q.map((e) => (e.id === id ? { ...e, ...p } : e)));

  async function uploadAll(files: FileList) {
    const entries = [...files].map((f, i) => ({
      file: f,
      entry: { id: `${Date.now()}-${i}`, name: f.name, progress: 0, state: "uploading" as const },
    }));
    setQueue((q) => [...entries.map((e) => e.entry), ...q]);
    // One at a time keeps memory and bandwidth predictable on slow connections.
    for (const { file, entry } of entries) {
      const kind = kindOf(file);
      if (!kind) {
        patch(entry.id, { state: "error", error: errorText("fileType") });
        continue;
      }
      try {
        const id = await uploadFile(file, kind, {
          onProgress: (p) => patch(entry.id, { progress: p }),
        });
        patch(entry.id, { state: "processing", progress: 1 });
        const item = await waitForMedia(id);
        if (item.status !== "READY") throw new UploadError(item.error ?? "processing");
        patch(entry.id, { state: "done" });
      } catch (err) {
        patch(entry.id, {
          state: "error",
          error: errorText(err instanceof UploadError ? err.code : "server"),
        });
      }
    }
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="upload-title"
        className="rounded-xl border-2 border-dashed border-border p-6"
      >
        <h2 id="upload-title" className="text-lg font-bold">
          {t("upload")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("uploadHint")}</p>
        {quota && (
          <p className="mt-1 text-sm text-muted-foreground">
            {t("quota", { used: bytes(quota.used), total: bytes(quota.total) })}
          </p>
        )}
        <input
          ref={input}
          id="media-upload"
          type="file"
          multiple
          className="sr-only"
          // The visible button opens it; keep the input out of the tab order but labelled.
          tabIndex={-1}
          aria-label={t("upload")}
          accept=".jpg,.jpeg,.png,.webp,.avif,.mp4,.webm,.mov,.vtt"
          onChange={(e) => {
            if (e.target.files?.length) void uploadAll(e.target.files);
            e.target.value = "";
          }}
        />
        <Button type="button" className="mt-4" onClick={() => input.current?.click()}>
          <Upload aria-hidden />
          {t("upload")}
        </Button>
        {queue.length > 0 && (
          <ul className="mt-4 space-y-2" aria-live="polite">
            {queue.map((e) => (
              <li key={e.id} className="text-sm">
                <span className="font-medium">{e.name}</span>{" "}
                {e.state === "uploading" && <>– {Math.round(e.progress * 100)} %</>}
                {e.state === "processing" && <>– {t("status.PROCESSING")}</>}
                {e.state === "done" && <>– {t("status.READY")}</>}
                {e.state === "error" && <span className="text-danger-foreground">– {e.error}</span>}
                {e.state === "uploading" && (
                  <progress className="mt-1 block h-2 w-full" max={1} value={e.progress} />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {items.length === 0 ? (
        <p>{t("empty")}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface"
            >
              <div className="flex aspect-video items-center justify-center bg-muted">
                {item.preview?.kind === "IMAGE" ? (
                  // eslint-disable-next-line @next/next/no-img-element -- thumbnail of a public derivative
                  <img src={item.preview.src} alt="" className="h-full w-full object-cover" />
                ) : item.preview?.kind === "VIDEO" && item.preview.poster ? (
                  // eslint-disable-next-line @next/next/no-img-element -- video poster
                  <img src={item.preview.poster} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-sm text-muted-foreground">{t(`kind.${item.kind}`)}</span>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4 text-sm">
                <h3 className="truncate text-base font-semibold" title={item.originalName}>
                  {item.originalName}
                </h3>
                <p className="flex flex-wrap gap-2">
                  <Badge>{t(`kind.${item.kind}`)}</Badge>
                  <Badge>{t(`status.${item.status as "READY"}`)}</Badge>
                </p>
                <p className="text-muted-foreground">
                  {bytes(item.size)}
                  {item.width && item.height
                    ? ` · ${t("dimensions", { width: item.width, height: item.height })}`
                    : ""}
                  {item.durationSec
                    ? ` · ${t("duration", { seconds: Math.round(item.durationSec) })}`
                    : ""}
                </p>
                <p className="text-muted-foreground">{t("usedIn", { count: item.usageCount })}</p>
                {showOwner && (
                  <p className="text-muted-foreground">{t("owner", { name: item.ownerName })}</p>
                )}
                {item.error && <p className="text-danger-foreground">{errorText(item.error)}</p>}
                {item.kind === "IMAGE" && item.status === "READY" && (
                  <form
                    className="mt-auto"
                    action={(fd) =>
                      startTransition(async () => {
                        const res = await updateMediaAltAction(
                          item.id,
                          String(fd.get("alt") ?? ""),
                        );
                        if (res.ok) toast.success(t("altSaved"));
                        else toast.error(te("server"));
                      })
                    }
                  >
                    <Label htmlFor={`alt-${item.id}`}>{t("alt")}</Label>
                    <div className="flex gap-2">
                      <Input
                        id={`alt-${item.id}`}
                        name="alt"
                        maxLength={300}
                        defaultValue={item.alt ?? ""}
                        aria-describedby={`alt-hint-${item.id}`}
                      />
                      <Button type="submit" variant="outline" disabled={pending}>
                        {t("saveAlt")}
                      </Button>
                    </div>
                    <p id={`alt-hint-${item.id}`} className="mt-1 text-xs text-muted-foreground">
                      {t("altHint")}
                    </p>
                  </form>
                )}
                <Button
                  type="button"
                  variant="link"
                  className="self-start text-danger-foreground"
                  onClick={() => setToDelete(item)}
                >
                  {t("delete")}
                  <span className="sr-only">: {item.originalName}</span>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={t("delete")}
        description={toDelete ? t("deleteConfirm", { name: toDelete.originalName }) : undefined}
      >
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => setToDelete(null)}>
            {tc("cancel")}
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                if (!toDelete) return;
                const res = await deleteMediaAction(toDelete.id);
                setToDelete(null);
                if (res.ok) toast.success(t("deleted"));
                else toast.error(res.error === "inUse" ? t("inUse") : te("server"));
                router.refresh();
              })
            }
          >
            {t("delete")}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
