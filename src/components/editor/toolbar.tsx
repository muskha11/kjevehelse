"use client";

import type {} from "@tiptap/extension-link";
import type {} from "@tiptap/extension-table";
import type {} from "@tiptap/starter-kit";
import { type Editor, useEditorState } from "@tiptap/react";
import {
  Bold,
  Film,
  ImageIcon,
  Images,
  Info,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  PlayCircle,
  Quote,
  Redo2,
  Table2,
  TextQuote,
  Underline,
  Undo2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import type * as React from "react";

import { Select } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import type { DialogRequest } from "./editor-context";

function ToolButton({
  label,
  onClick,
  active,
  disabled,
  showLabel,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  /** Shows the name next to the icon. */
  showLabel?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} // keep the editor selection
      onClick={onClick}
      className={cn(
        "inline-flex h-10 items-center justify-center rounded-md text-foreground hover:bg-muted disabled:opacity-40 [&_svg]:size-5",
        showLabel ? "gap-1.5 px-2.5 text-sm font-medium" : "w-10",
        active && "bg-primary-soft text-primary-soft-foreground",
      )}
    >
      {children}
      {showLabel && label}
    </button>
  );
}

const Sep = () => <span aria-hidden className="mx-1 h-6 w-px bg-border" />;

/** What a given editor allows; must match the schema its content is validated against. */
export type EditorFeatures = {
  headings: boolean;
  tables: boolean;
  media: boolean;
  citations: boolean;
};
export const ALL_FEATURES: EditorFeatures = {
  headings: true,
  tables: true,
  media: true,
  citations: true,
};

export function Toolbar({
  editor,
  open,
  features = ALL_FEATURES,
}: {
  editor: Editor;
  open: (r: DialogRequest) => void;
  features?: EditorFeatures;
}) {
  const ids = useId();
  const t = useTranslations("editor.toolbar");
  const tt = useTranslations("editor.table");
  const tc = useTranslations("editor.callout");
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      block: e.isActive("heading", { level: 2 })
        ? "h2"
        : e.isActive("heading", { level: 3 })
          ? "h3"
          : e.isActive("heading", { level: 4 })
            ? "h4"
            : "p",
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      link: e.isActive("link"),
      bulletList: e.isActive("bulletList"),
      orderedList: e.isActive("orderedList"),
      blockquote: e.isActive("blockquote"),
      callout: e.isActive("callout"),
      calloutVariant: (e.getAttributes("callout").variant as string | undefined) ?? "info",
      table: e.isActive("table"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const c = () => editor.chain().focus();

  return (
    <div className="sticky top-16 z-10 rounded-t-xl border-b border-border bg-surface">
      <div
        role="toolbar"
        aria-label={t("label")}
        className="flex flex-wrap items-center gap-0.5 p-1.5"
      >
        {features.headings && (
          <>
            <label htmlFor={`${ids}-block`} className="sr-only">
              {t("blockType")}
            </label>
            <Select
              id={`${ids}-block`}
              className="min-h-10 w-auto py-1 text-sm"
              value={s.block}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "p") c().setParagraph().run();
                else
                  c()
                    .setHeading({ level: Number(v.slice(1)) as 2 | 3 | 4 })
                    .run();
              }}
            >
              <option value="p">{t("paragraph")}</option>
              <option value="h2">{t("heading2")}</option>
              <option value="h3">{t("heading3")}</option>
              <option value="h4">{t("heading4")}</option>
            </Select>
            <Sep />
          </>
        )}
        <ToolButton label={t("bold")} active={s.bold} onClick={() => c().toggleBold().run()}>
          <Bold aria-hidden />
        </ToolButton>
        <ToolButton label={t("italic")} active={s.italic} onClick={() => c().toggleItalic().run()}>
          <Italic aria-hidden />
        </ToolButton>
        <ToolButton
          label={t("underline")}
          active={s.underline}
          onClick={() => c().toggleUnderline().run()}
        >
          <Underline aria-hidden />
        </ToolButton>
        <ToolButton label={t("link")} active={s.link} onClick={() => open({ kind: "link" })}>
          <Link2 aria-hidden />
        </ToolButton>
        <Sep />
        <ToolButton
          label={t("bulletList")}
          active={s.bulletList}
          onClick={() => c().toggleBulletList().run()}
        >
          <List aria-hidden />
        </ToolButton>
        <ToolButton
          label={t("orderedList")}
          active={s.orderedList}
          onClick={() => c().toggleOrderedList().run()}
        >
          <ListOrdered aria-hidden />
        </ToolButton>
        <ToolButton
          label={t("blockquote")}
          active={s.blockquote}
          onClick={() => c().toggleBlockquote().run()}
        >
          <Quote aria-hidden />
        </ToolButton>
        <ToolButton
          label={t("callout")}
          active={s.callout}
          onClick={() => (s.callout ? c().lift("callout").run() : c().wrapIn("callout").run())}
        >
          <Info aria-hidden />
        </ToolButton>
        <ToolButton label={t("horizontalRule")} onClick={() => c().setHorizontalRule().run()}>
          <Minus aria-hidden />
        </ToolButton>
        {features.tables && (
          <ToolButton
            label={t("table")}
            active={s.table}
            onClick={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
            disabled={s.table}
          >
            <Table2 aria-hidden />
          </ToolButton>
        )}
        <Sep />
        {features.media && (
          <>
            <ToolButton showLabel label={t("image")} onClick={() => open({ kind: "image" })}>
              <ImageIcon aria-hidden />
            </ToolButton>
            <ToolButton showLabel label={t("gallery")} onClick={() => open({ kind: "gallery" })}>
              <Images aria-hidden />
            </ToolButton>
            <ToolButton showLabel label={t("video")} onClick={() => open({ kind: "video" })}>
              <Film aria-hidden />
            </ToolButton>
            <ToolButton showLabel label={t("embed")} onClick={() => open({ kind: "embed" })}>
              <PlayCircle aria-hidden />
            </ToolButton>
          </>
        )}
        {features.citations && (
          <ToolButton label={t("citation")} onClick={() => open({ kind: "citation" })}>
            <TextQuote aria-hidden />
          </ToolButton>
        )}
        {(features.media || features.citations) && <Sep />}
        <ToolButton label={t("undo")} disabled={!s.canUndo} onClick={() => c().undo().run()}>
          <Undo2 aria-hidden />
        </ToolButton>
        <ToolButton label={t("redo")} disabled={!s.canRedo} onClick={() => c().redo().run()}>
          <Redo2 aria-hidden />
        </ToolButton>
      </div>

      {(s.table || s.callout) && (
        <div className="flex flex-wrap items-center gap-1 border-t border-border p-1.5 text-sm">
          {s.callout && (
            <>
              <label htmlFor={`${ids}-callout`} className="px-1 font-medium">
                {tc("variant")}
              </label>
              <Select
                id={`${ids}-callout`}
                className="min-h-9 w-auto py-1 text-sm"
                value={s.calloutVariant}
                onChange={(e) => c().updateAttributes("callout", { variant: e.target.value }).run()}
              >
                <option value="info">{tc("info")}</option>
                <option value="warning">{tc("warning")}</option>
                <option value="tip">{tc("tip")}</option>
              </Select>
            </>
          )}
          {s.table &&
            (
              [
                ["addRow", () => c().addRowAfter().run()],
                ["addColumn", () => c().addColumnAfter().run()],
                ["deleteRow", () => c().deleteRow().run()],
                ["deleteColumn", () => c().deleteColumn().run()],
                ["headerRow", () => c().toggleHeaderRow().run()],
                ["deleteTable", () => c().deleteTable().run()],
              ] as const
            ).map(([key, run]) => (
              <button
                key={key}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={run}
                className="min-h-9 rounded-md border border-border px-2.5 hover:bg-muted"
              >
                {tt(key)}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
