"use client";

import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import { type Editor, EditorContent, useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { useMemo, useState } from "react";

import { cleanEditorJson } from "@/lib/editor/clean";
import type { DocNode } from "@/lib/editor/schema";
import type { MediaItem } from "@/server/queries/media";

import {
  CitationDialog,
  EmbedDialog,
  GalleryDialog,
  ImageDialog,
  isAllowedHref,
  LinkDialog,
  VideoDialog,
} from "./dialogs";
import { type DialogRequest, type EditorEnv, EditorEnvContext } from "./editor-context";
import { Callout, Citation, EmbedNode, GalleryNode, ImageNode, VideoNode } from "./nodes";
import { ALL_FEATURES, type EditorFeatures, Toolbar } from "./toolbar";

/** TipTap extensions for a feature set. Shared by the article editor and admin content forms. */
export function editorExtensions(placeholder: string, features: EditorFeatures = ALL_FEATURES) {
  return [
    StarterKit.configure({
      heading: features.headings ? { levels: [2, 3, 4] } : false,
      code: false,
      codeBlock: false,
      strike: false,
      link: {
        openOnClick: false,
        autolink: true,
        defaultProtocol: "https",
        isAllowedUri: (url) => isAllowedHref(url),
        HTMLAttributes: { rel: "noopener noreferrer", target: null },
      },
    }),
    ...(features.tables
      ? [Table.configure({ resizable: false }), TableRow, TableHeader, TableCell]
      : []),
    Placeholder.configure({ placeholder }),
    Callout,
    ...(features.citations ? [Citation] : []),
    ...(features.media ? [ImageNode, GalleryNode, VideoNode, EmbedNode] : []),
  ];
}

/** Renders the open insert/edit dialog, if any. */
export function EditorDialogs({
  editor,
  dialog,
  onClose,
}: {
  editor: Editor | null;
  dialog: DialogRequest | null;
  onClose: () => void;
}) {
  if (!editor || !dialog) return null;
  switch (dialog.kind) {
    case "image":
      return <ImageDialog editor={editor} request={dialog} onClose={onClose} />;
    case "gallery":
      return <GalleryDialog editor={editor} request={dialog} onClose={onClose} />;
    case "video":
      return <VideoDialog editor={editor} request={dialog} onClose={onClose} />;
    case "embed":
      return <EmbedDialog editor={editor} request={dialog} onClose={onClose} />;
    case "link":
      return <LinkDialog editor={editor} onClose={onClose} />;
    case "citation":
      return <CitationDialog editor={editor} onClose={onClose} />;
  }
}

/**
 * Rich-text control for ordinary forms: the document travels as JSON in a hidden input named
 * `name`, and the server validates it with the matching schema (docSchema / shortDocSchema).
 */
export function RichTextField({
  name,
  label,
  hint,
  error,
  initial,
  features,
  media: initialMedia = [],
  placeholder,
}: {
  name: string;
  label: string;
  hint?: string;
  error?: string;
  initial: DocNode;
  features: EditorFeatures;
  media?: MediaItem[];
  placeholder: string;
}) {
  const [json, setJson] = useState(() => JSON.stringify(initial));
  const [dialog, setDialog] = useState<DialogRequest | null>(null);
  const [media, setMedia] = useState(() => new Map(initialMedia.map((m) => [m.id, m])));
  const labelId = `${name}-label`;

  const editor = useEditor({
    immediatelyRender: false,
    extensions: editorExtensions(placeholder, features),
    content: initial,
    editorProps: {
      attributes: {
        class: "article-prose max-w-none min-h-48 px-4 py-4 focus:outline-none",
        "aria-labelledby": labelId,
        ...(hint || error
          ? {
              "aria-describedby": [hint && `${name}-hint`, error && `${name}-error`]
                .filter(Boolean)
                .join(" "),
            }
          : {}),
        ...(error ? { "aria-invalid": "true" } : {}),
        "aria-multiline": "true",
        role: "textbox",
      },
    },
    onUpdate: ({ editor: e }) => setJson(JSON.stringify(cleanEditorJson(e.getJSON()))),
  });

  const env = useMemo<EditorEnv>(
    () => ({
      media,
      rememberMedia: (item) => setMedia((prev) => new Map(prev).set(item.id, item)),
      openDialog: setDialog,
      references: [],
    }),
    [media],
  );

  return (
    <EditorEnvContext.Provider value={env}>
      <div>
        <p id={labelId} className="mb-1.5 text-sm font-semibold">
          {label}
        </p>
        <div className="article-editor rounded-xl border border-input bg-surface focus-within:border-ring">
          {editor && <Toolbar editor={editor} open={setDialog} features={features} />}
          <EditorContent editor={editor} />
        </div>
        <input type="hidden" name={name} value={json} />
        {hint && (
          <p id={`${name}-hint`} className="mt-1.5 text-sm text-muted-foreground">
            {hint}
          </p>
        )}
        {error && (
          <p id={`${name}-error`} className="mt-1.5 text-sm font-medium text-danger-foreground">
            {error}
          </p>
        )}
      </div>
      <EditorDialogs editor={editor} dialog={dialog} onClose={() => setDialog(null)} />
    </EditorEnvContext.Provider>
  );
}
