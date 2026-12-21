"use client";

import type {} from "@tiptap/extension-link";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseEmbedUrl } from "@/lib/editor/clean";
import type { MediaItem } from "@/server/queries/media";

import { type DialogRequest, useEditorEnv } from "./editor-context";
import { MediaPicker } from "./media-picker";

type Props = { editor: Editor; request: DialogRequest; onClose: () => void };

/** Attributes of the node being edited, or undefined when inserting. */
function currentAttrs(editor: Editor, request: DialogRequest): Record<string, unknown> | undefined {
  if (!("pos" in request) || typeof request.pos !== "number") return undefined;
  return editor.state.doc.nodeAt(request.pos)?.attrs;
}

/**
 * Inserting while a whole node (e.g. an image) is selected would replace it. Move the cursor
 * just after the selected node instead, so inserts never delete content by surprise.
 */
export function insertAfterSelectedNode(editor: Editor) {
  const { selection } = editor.state;
  if (!(selection instanceof NodeSelection)) return;
  editor
    .chain()
    .command(({ tr }) => {
      tr.setSelection(TextSelection.near(tr.doc.resolve(selection.to)));
      return true;
    })
    .run();
}

function apply(
  editor: Editor,
  request: DialogRequest,
  type: string,
  attrs: Record<string, unknown>,
) {
  const pos = "pos" in request ? request.pos : undefined;
  if (typeof pos === "number") {
    editor
      .chain()
      .focus()
      .command(({ tr }) => {
        tr.setNodeMarkup(pos, undefined, attrs);
        return true;
      })
      .run();
  } else {
    insertAfterSelectedNode(editor);
    editor.chain().focus().insertContent({ type, attrs }).run();
  }
}

const optional = (v: string) => (v.trim() ? v.trim() : null);

function FieldError({ id, message }: { id: string; message: string | null }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-sm font-medium text-danger-foreground">
      {message}
    </p>
  );
}

function Actions({ submit, onClose }: { submit: string; onClose: () => void }) {
  const t = useTranslations("common");
  return (
    <div className="mt-6 flex justify-end gap-2">
      <Button type="button" variant="ghost" onClick={onClose}>
        {t("cancel")}
      </Button>
      <Button type="submit">{submit}</Button>
    </div>
  );
}

export function ImageDialog({ editor, request, onClose }: Props) {
  const t = useTranslations("editor.imageDialog");
  const env = useEditorEnv();
  const initial = currentAttrs(editor, request);
  const [mediaId, setMediaId] = useState((initial?.mediaId as string) ?? "");
  const [alt, setAlt] = useState((initial?.alt as string) ?? "");
  const [decorative, setDecorative] = useState(Boolean(initial?.decorative));
  const [caption, setCaption] = useState((initial?.caption as string) ?? "");
  const [align, setAlign] = useState((initial?.align as string) ?? "center");
  const [error, setError] = useState<string | null>(null);

  const choose = (item: MediaItem) => {
    env.rememberMedia(item);
    setMediaId(item.id);
    if (!alt && item.alt) setAlt(item.alt);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t("title")}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!mediaId) return setError(t("choose"));
          if (!decorative && !alt.trim()) return setError(t("altRequired"));
          apply(editor, request, "image", {
            mediaId,
            alt: decorative ? "" : alt.trim(),
            decorative,
            caption: optional(caption),
            align,
          });
          onClose();
        }}
      >
        <MediaPicker kind="IMAGE" selected={mediaId ? [mediaId] : []} onToggle={choose} />
        <div className="mt-4 space-y-4">
          <div>
            <Label htmlFor="img-alt">{t("alt")}</Label>
            <Textarea
              id="img-alt"
              className="min-h-20"
              maxLength={300}
              value={alt}
              disabled={decorative}
              onChange={(e) => setAlt(e.target.value)}
              aria-describedby="img-alt-hint img-error"
            />
            <p id="img-alt-hint" className="mt-1.5 text-sm text-muted-foreground">
              {t("altHint")}
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-5"
              checked={decorative}
              onChange={(e) => setDecorative(e.target.checked)}
            />
            {t("decorative")}
          </label>
          <div>
            <Label htmlFor="img-caption">{t("caption")}</Label>
            <Input
              id="img-caption"
              maxLength={500}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="img-align">{t("align")}</Label>
            <Select id="img-align" value={align} onChange={(e) => setAlign(e.target.value)}>
              <option value="center">{t("alignCenter")}</option>
              <option value="wide">{t("alignWide")}</option>
              <option value="left">{t("alignLeft")}</option>
              <option value="right">{t("alignRight")}</option>
            </Select>
          </div>
          <FieldError id="img-error" message={error} />
        </div>
        <Actions submit={initial ? t("update") : t("insert")} onClose={onClose} />
      </form>
    </Dialog>
  );
}

type GalleryItem = { mediaId: string; alt: string; decorative: boolean };

export function GalleryDialog({ editor, request, onClose }: Props) {
  const t = useTranslations("editor.galleryDialog");
  const ti = useTranslations("editor.imageDialog");
  const env = useEditorEnv();
  const initial = currentAttrs(editor, request);
  const [items, setItems] = useState<GalleryItem[]>(
    (initial?.items as GalleryItem[] | undefined) ?? [],
  );
  const [caption, setCaption] = useState((initial?.caption as string) ?? "");
  const [error, setError] = useState<string | null>(null);

  const toggle = (m: MediaItem) => {
    env.rememberMedia(m);
    setItems((prev) =>
      prev.some((i) => i.mediaId === m.id)
        ? prev.filter((i) => i.mediaId !== m.id)
        : prev.length >= 24
          ? prev
          : [...prev, { mediaId: m.id, alt: m.alt ?? "", decorative: false }],
    );
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("title")}
      description={t("hint")}
      className="w-[min(48rem,calc(100vw-2rem))]"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (items.length < 2) return setError(t("tooFew"));
          if (items.some((i) => !i.decorative && !i.alt.trim())) return setError(ti("altRequired"));
          apply(editor, request, "gallery", {
            items: items.map((i) => ({
              mediaId: i.mediaId,
              alt: i.alt.trim(),
              decorative: i.decorative,
              align: "center",
            })),
            caption: optional(caption),
          });
          onClose();
        }}
      >
        <MediaPicker kind="IMAGE" selected={items.map((i) => i.mediaId)} onToggle={toggle} />
        <ol className="mt-4 space-y-3">
          {items.map((item, n) => (
            <li key={item.mediaId}>
              <Label htmlFor={`gal-alt-${item.mediaId}`}>{t("itemAlt", { n: n + 1 })}</Label>
              <Input
                id={`gal-alt-${item.mediaId}`}
                maxLength={300}
                value={item.alt}
                onChange={(e) =>
                  setItems((prev) =>
                    prev.map((i) =>
                      i.mediaId === item.mediaId ? { ...i, alt: e.target.value } : i,
                    ),
                  )
                }
              />
            </li>
          ))}
        </ol>
        <div className="mt-4">
          <Label htmlFor="gal-caption">{t("caption")}</Label>
          <Input
            id="gal-caption"
            maxLength={500}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
          />
        </div>
        <FieldError id="gal-error" message={error} />
        <Actions submit={initial ? t("update") : t("insert")} onClose={onClose} />
      </form>
    </Dialog>
  );
}

export function VideoDialog({ editor, request, onClose }: Props) {
  const t = useTranslations("editor.videoDialog");
  const ti = useTranslations("editor.imageDialog");
  const env = useEditorEnv();
  const initial = currentAttrs(editor, request);
  const [mediaId, setMediaId] = useState((initial?.mediaId as string) ?? "");
  const [captionsId, setCaptionsId] = useState((initial?.captionsMediaId as string) ?? "");
  const [title, setTitle] = useState((initial?.title as string) ?? "");
  const [caption, setCaption] = useState((initial?.caption as string) ?? "");
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t("title")}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!mediaId) return setError(t("chooseVideo"));
          if (!title.trim()) return setError(t("titleRequired"));
          apply(editor, request, "video", {
            mediaId,
            title: title.trim(),
            captionsMediaId: captionsId || null,
            caption: optional(caption),
          });
          onClose();
        }}
      >
        <MediaPicker
          kind="VIDEO"
          selected={mediaId ? [mediaId] : []}
          onToggle={(m) => {
            env.rememberMedia(m);
            setMediaId(m.id);
          }}
        />
        <div className="mt-4 space-y-4">
          <div>
            <Label htmlFor="vid-title">{t("videoTitle")}</Label>
            <Input
              id="vid-title"
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-describedby="vid-title-hint"
            />
            <p id="vid-title-hint" className="mt-1.5 text-sm text-muted-foreground">
              {t("videoTitleHint")}
            </p>
          </div>
          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold">{t("captions")}</legend>
            <p className="mb-2 text-sm text-muted-foreground">{t("captionsHint")}</p>
            <MediaPicker
              kind="CAPTION"
              selected={captionsId ? [captionsId] : []}
              onToggle={(m) => {
                env.rememberMedia(m);
                setCaptionsId((cur) => (cur === m.id ? "" : m.id));
              }}
            />
          </fieldset>
          <div>
            <Label htmlFor="vid-caption">{ti("caption")}</Label>
            <Input
              id="vid-caption"
              maxLength={500}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
            />
          </div>
          <FieldError id="vid-error" message={error} />
        </div>
        <Actions submit={initial ? t("update") : t("insert")} onClose={onClose} />
      </form>
    </Dialog>
  );
}

export function EmbedDialog({ editor, request, onClose }: Props) {
  const t = useTranslations("editor.embedDialog");
  const tv = useTranslations("editor.videoDialog");
  const initial = currentAttrs(editor, request);
  const initialUrl = initial
    ? initial.provider === "youtube"
      ? `https://www.youtube.com/watch?v=${String(initial.videoId)}`
      : `https://vimeo.com/${String(initial.videoId)}`
    : "";
  const [url, setUrl] = useState(initialUrl);
  const [title, setTitle] = useState((initial?.title as string) ?? "");
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("title")}
      description={t("privacy")}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const parsed = parseEmbedUrl(url);
          if (!parsed) return setError(t("invalid"));
          if (!title.trim()) return setError(tv("titleRequired"));
          apply(editor, request, "embed", {
            ...parsed,
            start: parsed.start ?? null,
            title: title.trim(),
          });
          onClose();
        }}
        className="space-y-4"
      >
        <div>
          <Label htmlFor="embed-url">{t("url")}</Label>
          <Input
            id="embed-url"
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            aria-describedby="embed-url-hint"
          />
          <p id="embed-url-hint" className="mt-1.5 text-sm text-muted-foreground">
            {t("urlHint")}
          </p>
        </div>
        <div>
          <Label htmlFor="embed-title">{t("videoTitle")}</Label>
          <Input
            id="embed-title"
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <FieldError id="embed-error" message={error} />
        <Actions submit={t("insert")} onClose={onClose} />
      </form>
    </Dialog>
  );
}

/** Same rules as the stored schema: http(s), site-relative paths, anchors and mailto. */
export function isAllowedHref(href: string): boolean {
  if (href.startsWith("/") && !href.startsWith("//")) return true;
  if (href.startsWith("#")) return href.length > 1;
  if (href.startsWith("mailto:")) return /^mailto:[^\s<>"]+$/.test(href);
  try {
    const u = new URL(href);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export function LinkDialog({ editor, onClose }: Omit<Props, "request">) {
  const t = useTranslations("editor.link");
  const [href, setHref] = useState((editor.getAttributes("link").href as string | undefined) ?? "");
  const [error, setError] = useState<string | null>(null);
  const existing = editor.isActive("link");
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t("title")}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const value = href.trim();
          if (!isAllowedHref(value)) return setError(t("invalid"));
          editor.chain().focus().extendMarkRange("link").setLink({ href: value }).run();
          onClose();
        }}
      >
        <Label htmlFor="link-href">{t("url")}</Label>
        <Input
          id="link-href"
          value={href}
          onChange={(e) => setHref(e.target.value)}
          aria-describedby="link-hint"
          autoFocus
        />
        <p id="link-hint" className="mt-1.5 text-sm text-muted-foreground">
          {t("urlHint")}
        </p>
        <FieldError id="link-error" message={error} />
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          {existing && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                editor.chain().focus().extendMarkRange("link").unsetLink().run();
                onClose();
              }}
            >
              {t("remove")}
            </Button>
          )}
          <Button type="submit">{t("apply")}</Button>
        </div>
      </form>
    </Dialog>
  );
}

export function CitationDialog({ editor, onClose }: Omit<Props, "request">) {
  const t = useTranslations("editor.citationDialog");
  const { references } = useEditorEnv();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t("title")}>
      {references.length === 0 ? (
        <p>{t("empty")}</p>
      ) : (
        <ul className="space-y-2">
          {references.map((r) => (
            <li key={r.key}>
              <button
                type="button"
                className="w-full rounded-lg border border-border p-3 text-left text-sm hover:bg-muted"
                onClick={() => {
                  insertAfterSelectedNode(editor);
                  editor
                    .chain()
                    .focus()
                    .insertContent({ type: "citation", attrs: { refKey: r.key } })
                    .run();
                  onClose();
                }}
              >
                <span className="font-semibold">{r.authors}</span>. {r.title}
                {r.year ? ` (${r.year})` : ""}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
