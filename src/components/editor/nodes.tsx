"use client";

import { mergeAttributes, Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import { Film, ImageIcon, Images, PlayCircle } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import { type DialogRequest, useEditorEnv } from "./editor-context";

/**
 * Custom nodes matching src/lib/editor/schema.ts. Media and embeds are atoms edited through
 * dialogs; their attributes are the stored attributes, nothing more.
 */

const attr = (defaultValue: unknown) => ({ default: defaultValue, rendered: false });

export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      variant: {
        default: "info",
        parseHTML: (el) => el.getAttribute("data-variant") ?? "info",
        renderHTML: (a) => ({ "data-variant": a.variant as string }),
      },
    };
  },
  parseHTML: () => [{ tag: "div[data-callout]" }],
  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-callout": "", class: "editor-callout" }),
      0,
    ];
  },
});

function CitationView({ node, editor }: ReactNodeViewProps) {
  const env = useEditorEnv();
  const key = node.attrs.refKey as string;
  // Same numbering as the public page: order of first citation in the text.
  const order: string[] = [];
  editor.state.doc.descendants((n) => {
    if (n.type.name === "citation" && !order.includes(n.attrs.refKey as string))
      order.push(n.attrs.refKey as string);
  });
  const known = env.references.some((r) => r.key === key);
  return (
    <NodeViewWrapper
      as="sup"
      className={known ? "editor-citation" : "editor-citation editor-citation-missing"}
    >
      [{order.indexOf(key) + 1}]
    </NodeViewWrapper>
  );
}

export const Citation = Node.create({
  name: "citation",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({ refKey: attr("") }),
  parseHTML: () => [{ tag: "sup[data-citation]" }],
  renderHTML: ({ node }) => ["sup", { "data-citation": node.attrs.refKey as string }],
  addNodeView: () => ReactNodeViewRenderer(CitationView, { as: "span" }),
});

function MediaFrame({
  label,
  icon,
  children,
  request,
  getPos,
  deleteNode,
  selected,
}: {
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  request: DialogRequest["kind"];
  getPos: ReactNodeViewProps["getPos"];
  deleteNode: () => void;
  selected: boolean;
}) {
  const t = useTranslations("editor.media");
  const env = useEditorEnv();
  return (
    <NodeViewWrapper
      className={`editor-media ${selected ? "is-selected" : ""}`}
      data-drag-handle=""
      contentEditable={false}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2 text-sm">
        <span className="flex items-center gap-2 font-semibold">
          {icon}
          {label}
        </span>
        <span className="flex gap-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              const pos = getPos();
              if (typeof pos === "number") env.openDialog({ kind: request, pos } as DialogRequest);
            }}
          >
            {t("edit")}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={deleteNode}>
            {t("remove")}
          </Button>
        </span>
      </div>
      <div className="p-3">{children}</div>
    </NodeViewWrapper>
  );
}

function Thumb({ mediaId, alt }: { mediaId: string; alt: string }) {
  const t = useTranslations("editor.media");
  const item = useEditorEnv().media.get(mediaId);
  if (!item) return <p className="text-sm text-muted-foreground">{t("missing")}</p>;
  if (item.preview?.kind !== "IMAGE")
    return <p className="text-sm text-muted-foreground">{t("processing")}</p>;
  // eslint-disable-next-line @next/next/no-img-element -- editor preview of a public derivative
  return <img src={item.preview.src} alt={alt} className="max-h-72 w-auto rounded-md" />;
}

function ImageView(props: ReactNodeViewProps) {
  const t = useTranslations("editor.toolbar");
  const a = props.node.attrs as {
    mediaId: string;
    alt: string;
    decorative: boolean;
    caption?: string;
  };
  return (
    <MediaFrame
      {...props}
      label={t("image")}
      icon={<ImageIcon aria-hidden className="size-4" />}
      request="image"
    >
      <Thumb mediaId={a.mediaId} alt={a.decorative ? "" : a.alt} />
      {a.caption && <p className="mt-2 text-sm text-muted-foreground">{a.caption}</p>}
    </MediaFrame>
  );
}

function GalleryView(props: ReactNodeViewProps) {
  const t = useTranslations("editor.toolbar");
  const a = props.node.attrs as { items: { mediaId: string; alt: string }[]; caption?: string };
  return (
    <MediaFrame
      {...props}
      label={t("gallery")}
      icon={<Images aria-hidden className="size-4" />}
      request="gallery"
    >
      <div className="grid grid-cols-3 gap-2">
        {a.items.map((i) => (
          <Thumb key={i.mediaId} mediaId={i.mediaId} alt={i.alt} />
        ))}
      </div>
    </MediaFrame>
  );
}

function VideoView(props: ReactNodeViewProps) {
  const t = useTranslations("editor.toolbar");
  const env = useEditorEnv();
  const a = props.node.attrs as { mediaId: string; title: string; captionsMediaId?: string };
  const item = env.media.get(a.mediaId);
  const poster = item?.preview?.kind === "VIDEO" ? item.preview.poster : null;
  return (
    <MediaFrame
      {...props}
      label={t("video")}
      icon={<Film aria-hidden className="size-4" />}
      request="video"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- poster preview */}
      {poster && <img src={poster} alt="" className="max-h-60 rounded-md" />}
      <p className="mt-2 font-medium">{a.title}</p>
    </MediaFrame>
  );
}

function EmbedView(props: ReactNodeViewProps) {
  const t = useTranslations("editor.toolbar");
  const a = props.node.attrs as { provider: string; videoId: string; title: string };
  return (
    <MediaFrame
      {...props}
      label={t("embed")}
      icon={<PlayCircle aria-hidden className="size-4" />}
      request="embed"
    >
      <p className="font-medium">{a.title}</p>
      <p className="text-sm text-muted-foreground">
        {a.provider === "youtube" ? "YouTube" : "Vimeo"} · {a.videoId}
      </p>
    </MediaFrame>
  );
}

function atomNode(
  name: string,
  attrs: Record<string, unknown>,
  view: (p: ReactNodeViewProps) => React.ReactNode,
) {
  return Node.create({
    name,
    group: "block",
    atom: true,
    draggable: true,
    selectable: true,
    addAttributes: () => Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k, attr(v)])),
    parseHTML: () => [{ tag: `div[data-node="${name}"]` }],
    renderHTML: () => ["div", { "data-node": name }],
    addNodeView: () => ReactNodeViewRenderer(view),
  });
}

export const ImageNode = atomNode(
  "image",
  { mediaId: "", alt: "", decorative: false, caption: null, align: "center" },
  ImageView,
);
export const GalleryNode = atomNode("gallery", { items: [], caption: null }, GalleryView);
export const VideoNode = atomNode(
  "video",
  { mediaId: "", title: "", captionsMediaId: null, caption: null },
  VideoView,
);
export const EmbedNode = atomNode(
  "embed",
  { provider: "youtube", videoId: "", title: "", start: null },
  EmbedView,
);
