import { z } from "zod";

/**
 * Strict schema for rich-text documents (TipTap/ProseMirror JSON).
 *
 * Every document is validated against this schema before it is stored, and the
 * public renderer only knows these node and mark types. Anything else – raw HTML,
 * iframes, scripts, unknown attributes – is rejected. See docs/SECURITY_REVIEW.md.
 */

export const MAX_TEXT_NODE_LENGTH = 20_000;
export const MAX_DEPTH = 8;

const safeUrl = z
  .string()
  .max(2048)
  .refine((v) => {
    if (v.startsWith("/") && !v.startsWith("//")) return true; // site-relative
    if (v.startsWith("#")) return true; // in-page anchor
    if (v.startsWith("mailto:")) return /^mailto:[^\s<>"]+$/.test(v);
    try {
      const u = new URL(v);
      return u.protocol === "https:" || u.protocol === "http:";
    } catch {
      return false;
    }
  }, "Ugyldig lenke");

export const linkMarkSchema = z.object({
  type: z.literal("link"),
  attrs: z.object({ href: safeUrl }).strip(),
});

export const markSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("bold") }).strip(),
  z.object({ type: z.literal("italic") }).strip(),
  z.object({ type: z.literal("underline") }).strip(),
  linkMarkSchema,
]);
export type Mark = z.infer<typeof markSchema>;

const textNode = z
  .object({
    type: z.literal("text"),
    text: z.string().min(1).max(MAX_TEXT_NODE_LENGTH),
    marks: z.array(markSchema).max(4).optional(),
  })
  .strip();

const hardBreak = z.object({ type: z.literal("hardBreak") }).strip();

/** Inline citation marker; `refKey` points at a Reference of the same revision. */
const citation = z
  .object({
    type: z.literal("citation"),
    attrs: z.object({ refKey: z.string().regex(/^[a-z0-9_-]{1,40}$/i) }).strip(),
  })
  .strip();

export const inlineSchema = z.discriminatedUnion("type", [textNode, hardBreak, citation]);
export type InlineNode = z.infer<typeof inlineSchema>;

const inlineContent = z.array(inlineSchema).max(2000).optional();

const mediaId = z.string().regex(/^[a-z0-9]{20,40}$/, "Ugyldig medie-ID");

const imageAttrs = z
  .object({
    mediaId,
    alt: z.string().max(300).default(""),
    decorative: z.boolean().default(false),
    caption: z.string().max(500).optional(),
    align: z.enum(["center", "wide", "left", "right"]).default("center"),
  })
  .strip()
  .refine((a) => a.decorative || a.alt.trim().length > 0, {
    message: "Bilder må ha alternativ tekst eller merkes som dekorative",
    path: ["alt"],
  });

const youtubeId = /^[A-Za-z0-9_-]{11}$/;
const vimeoId = /^\d{6,12}$/;

const embedAttrs = z
  .object({
    provider: z.enum(["youtube", "vimeo"]),
    videoId: z.string(),
    title: z.string().min(1).max(200),
    start: z.number().int().min(0).max(86_400).optional(),
  })
  .strip()
  .refine((a) => (a.provider === "youtube" ? youtubeId : vimeoId).test(a.videoId), {
    message: "Ugyldig video-ID",
    path: ["videoId"],
  });

export type BlockNode =
  | { type: "paragraph"; content?: InlineNode[] }
  | { type: "heading"; attrs: { level: 2 | 3 | 4 }; content?: InlineNode[] }
  | { type: "bulletList"; content: ListItemNode[] }
  | { type: "orderedList"; attrs?: { start?: number }; content: ListItemNode[] }
  | { type: "blockquote"; content: BlockNode[] }
  | { type: "callout"; attrs: { variant: "info" | "warning" | "tip" }; content: BlockNode[] }
  | { type: "horizontalRule" }
  | { type: "table"; content: TableRowNode[] }
  | { type: "image"; attrs: z.infer<typeof imageAttrs> }
  | {
      type: "gallery";
      attrs: { items: z.infer<typeof imageAttrs>[]; caption?: string };
    }
  | {
      type: "video";
      attrs: { mediaId: string; title: string; captionsMediaId?: string; caption?: string };
    }
  | { type: "embed"; attrs: z.infer<typeof embedAttrs> };

export type ListItemNode = { type: "listItem"; content: BlockNode[] };
export type TableCellNode = {
  type: "tableCell" | "tableHeader";
  attrs?: { colspan?: number; rowspan?: number };
  content: BlockNode[];
};
export type TableRowNode = { type: "tableRow"; content: TableCellNode[] };
export type DocNode = { type: "doc"; content: BlockNode[] };

const listItem: z.ZodType<ListItemNode> = z.lazy(() =>
  z.object({ type: z.literal("listItem"), content: z.array(blockSchema).min(1).max(50) }).strip(),
);

const tableCell: z.ZodType<TableCellNode> = z.lazy(() =>
  z
    .object({
      type: z.enum(["tableCell", "tableHeader"]),
      attrs: z
        .object({
          colspan: z.number().int().min(1).max(20).optional(),
          rowspan: z.number().int().min(1).max(50).optional(),
        })
        .strip()
        .optional(),
      content: z.array(blockSchema).min(1).max(20),
    })
    .strip(),
);

const tableRow: z.ZodType<TableRowNode> = z
  .object({ type: z.literal("tableRow"), content: z.array(tableCell).min(1).max(20) })
  .strip();

export const blockSchema: z.ZodType<BlockNode> = z.lazy(() =>
  z.discriminatedUnion("type", [
    z.object({ type: z.literal("paragraph"), content: inlineContent }).strip(),
    z
      .object({
        type: z.literal("heading"),
        attrs: z.object({ level: z.union([z.literal(2), z.literal(3), z.literal(4)]) }).strip(),
        content: inlineContent,
      })
      .strip(),
    z.object({ type: z.literal("bulletList"), content: z.array(listItem).min(1).max(200) }).strip(),
    z
      .object({
        type: z.literal("orderedList"),
        attrs: z
          .object({ start: z.number().int().min(1).max(10_000).optional() })
          .strip()
          .optional(),
        content: z.array(listItem).min(1).max(200),
      })
      .strip(),
    z
      .object({ type: z.literal("blockquote"), content: z.array(blockSchema).min(1).max(50) })
      .strip(),
    z
      .object({
        type: z.literal("callout"),
        attrs: z.object({ variant: z.enum(["info", "warning", "tip"]) }).strip(),
        content: z.array(blockSchema).min(1).max(50),
      })
      .strip(),
    z.object({ type: z.literal("horizontalRule") }).strip(),
    z.object({ type: z.literal("table"), content: z.array(tableRow).min(1).max(200) }).strip(),
    z.object({ type: z.literal("image"), attrs: imageAttrs }).strip(),
    z
      .object({
        type: z.literal("gallery"),
        attrs: z
          .object({
            items: z.array(imageAttrs).min(2).max(24),
            caption: z.string().max(500).optional(),
          })
          .strip(),
      })
      .strip(),
    z
      .object({
        type: z.literal("video"),
        attrs: z
          .object({
            mediaId,
            title: z.string().min(1).max(200),
            captionsMediaId: mediaId.optional(),
            caption: z.string().max(500).optional(),
          })
          .strip(),
      })
      .strip(),
    z.object({ type: z.literal("embed"), attrs: embedAttrs }).strip(),
  ]),
);

export const docSchema: z.ZodType<DocNode> = z
  .object({ type: z.literal("doc"), content: z.array(blockSchema).max(5000) })
  .strip();

/** Restricted schema for short texts (profile bio, FAQ answers): no media, tables or embeds. */
const restrictedBlock: z.ZodType<BlockNode> = z.lazy(() =>
  blockSchema.refine(
    (b) => !["image", "gallery", "video", "embed", "table", "heading"].includes(b.type),
    "Denne blokktypen er ikke tillatt her",
  ),
);
export const shortDocSchema: z.ZodType<DocNode> = z
  .object({ type: z.literal("doc"), content: z.array(restrictedBlock).max(100) })
  .strip();

function depth(node: unknown, d = 0): number {
  if (!node || typeof node !== "object") return d;
  const content = (node as { content?: unknown }).content;
  if (!Array.isArray(content)) return d;
  return Math.max(d, ...content.map((c) => depth(c, d + 1)));
}

/** Parse and validate untrusted editor JSON. Throws a ZodError on invalid input. */
export function parseDoc(input: unknown, schema: z.ZodType<DocNode> = docSchema): DocNode {
  if (depth(input) > MAX_DEPTH + 4) throw new Error("Dokumentet er for dypt nøstet");
  return schema.parse(input);
}

export const emptyDoc: DocNode = { type: "doc", content: [] };
