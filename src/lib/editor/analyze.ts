import { slugify } from "@/lib/slug";

import type { BlockNode, DocNode, InlineNode } from "./schema";

/** Helpers that inspect a validated document: plain text, headings, citations, media. */

type AnyNode = BlockNode | InlineNode | { type: string; content?: unknown; attrs?: unknown };

function children(node: AnyNode): AnyNode[] {
  const c = (node as { content?: unknown }).content;
  return Array.isArray(c) ? (c as AnyNode[]) : [];
}

function walk(nodes: AnyNode[], visit: (n: AnyNode) => void): void {
  for (const n of nodes) {
    visit(n);
    walk(children(n), visit);
  }
}

export function inlineText(content: InlineNode[] | undefined): string {
  return (content ?? [])
    .map((n) => (n.type === "text" ? n.text : n.type === "hardBreak" ? " " : ""))
    .join("");
}

const BLOCK_SEPARATED = new Set(["paragraph", "heading", "listItem", "tableCell", "tableHeader"]);

/** Plain text for search indexing, summaries and reading time. */
export function docToPlainText(doc: DocNode): string {
  const parts: string[] = [];
  const visit = (nodes: AnyNode[]) => {
    for (const n of nodes) {
      if (n.type === "text") parts.push((n as { text: string }).text);
      else if (n.type === "hardBreak") parts.push(" ");
      else if (n.type === "image") {
        const a = (n as Extract<BlockNode, { type: "image" }>).attrs;
        if (a.caption) parts.push(` ${a.caption} `);
      }
      visit(children(n));
      if (BLOCK_SEPARATED.has(n.type)) parts.push("\n");
    }
  };
  visit(doc.content);
  return parts
    .join("")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

export function wordCount(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length;
}

/** Reading time at ~200 words/min (comfortable pace for health information). Minimum 1. */
export function readingMinutes(words: number): number {
  return Math.max(1, Math.round(words / 200));
}

export type TocEntry = { id: string; text: string; level: 2 | 3 | 4 };

/**
 * Headings with stable, unique anchor ids. The renderer uses the same function so
 * TOC links and heading ids always match.
 */
export function extractHeadings(doc: DocNode): TocEntry[] {
  const seen = new Map<string, number>();
  const out: TocEntry[] = [];
  walk(doc.content, (n) => {
    if (n.type !== "heading") return;
    const h = n as Extract<BlockNode, { type: "heading" }>;
    const text = inlineText(h.content).trim();
    if (!text) return;
    const base = slugify(text) || "seksjon";
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    out.push({ id: count === 0 ? base : `${base}-${count + 1}`, text, level: h.attrs.level });
  });
  return out;
}

/** Reference keys in order of first appearance; index + 1 is the displayed number. */
export function citationOrder(doc: DocNode): string[] {
  const order: string[] = [];
  walk(doc.content, (n) => {
    if (n.type === "citation") {
      const key = (n as Extract<InlineNode, { type: "citation" }>).attrs.refKey;
      if (!order.includes(key)) order.push(key);
    }
  });
  return order;
}

/** All media ids referenced by the document (images, galleries, videos, caption files). */
export function referencedMediaIds(doc: DocNode): string[] {
  const ids = new Set<string>();
  walk(doc.content, (n) => {
    if (n.type === "image") ids.add((n as Extract<BlockNode, { type: "image" }>).attrs.mediaId);
    if (n.type === "gallery")
      for (const i of (n as Extract<BlockNode, { type: "gallery" }>).attrs.items)
        ids.add(i.mediaId);
    if (n.type === "video") {
      const a = (n as Extract<BlockNode, { type: "video" }>).attrs;
      ids.add(a.mediaId);
      if (a.captionsMediaId) ids.add(a.captionsMediaId);
    }
  });
  return [...ids];
}

/** Media references with the kind each node requires (an image node must point at an image). */
export function mediaReferences(
  doc: DocNode,
): { id: string; kind: "IMAGE" | "VIDEO" | "CAPTION" }[] {
  const refs = new Map<string, "IMAGE" | "VIDEO" | "CAPTION">();
  walk(doc.content, (n) => {
    if (n.type === "image")
      refs.set((n as Extract<BlockNode, { type: "image" }>).attrs.mediaId, "IMAGE");
    if (n.type === "gallery")
      for (const i of (n as Extract<BlockNode, { type: "gallery" }>).attrs.items)
        refs.set(i.mediaId, "IMAGE");
    if (n.type === "video") {
      const a = (n as Extract<BlockNode, { type: "video" }>).attrs;
      refs.set(a.mediaId, "VIDEO");
      if (a.captionsMediaId) refs.set(a.captionsMediaId, "CAPTION");
    }
  });
  return [...refs].map(([id, kind]) => ({ id, kind }));
}

export function hasNodeType(doc: DocNode, type: string): boolean {
  let found = false;
  walk(doc.content, (n) => {
    if (n.type === type) found = true;
  });
  return found;
}

/** Images (including gallery items) that lack alt text and are not marked decorative. */
export function imagesMissingAlt(doc: DocNode): number {
  let missing = 0;
  walk(doc.content, (n) => {
    const items =
      n.type === "image"
        ? [(n as Extract<BlockNode, { type: "image" }>).attrs]
        : n.type === "gallery"
          ? (n as Extract<BlockNode, { type: "gallery" }>).attrs.items
          : [];
    for (const a of items) if (!a.decorative && !a.alt.trim()) missing++;
  });
  return missing;
}

export type BlockLabels = Record<"image" | "gallery" | "video" | "embed" | "rule", string>;

/**
 * One comparable line per visible block, for revision diffs. Nested blocks (lists, quotes,
 * callouts, tables) are flattened so a changed list item shows as one changed line.
 */
export function docToBlocks(doc: DocNode, labels: BlockLabels): string[] {
  const out: string[] = [];
  const visit = (blocks: BlockNode[], prefix: string) => {
    for (const b of blocks) {
      switch (b.type) {
        case "paragraph": {
          const text = inlineText(b.content).trim();
          if (text) out.push(prefix + text);
          break;
        }
        case "heading":
          out.push(`${prefix}${"#".repeat(b.attrs.level)} ${inlineText(b.content)}`);
          break;
        case "bulletList":
        case "orderedList":
          for (const item of b.content) visit(item.content, `${prefix}• `);
          break;
        case "blockquote":
          visit(b.content, `${prefix}> `);
          break;
        case "callout":
          visit(b.content, `${prefix}[${b.attrs.variant}] `);
          break;
        case "table":
          for (const row of b.content) {
            out.push(
              prefix +
                row.content
                  .map((cell) =>
                    cell.content
                      .map((p) =>
                        "content" in p && p.type === "paragraph" ? inlineText(p.content) : "",
                      )
                      .join(" "),
                  )
                  .join(" | "),
            );
          }
          break;
        case "horizontalRule":
          out.push(prefix + labels.rule);
          break;
        case "image":
          out.push(
            `${prefix}[${labels.image}] ${b.attrs.alt}${b.attrs.caption ? ` – ${b.attrs.caption}` : ""}`,
          );
          break;
        case "gallery":
          out.push(`${prefix}[${labels.gallery}] ${b.attrs.items.map((i) => i.alt).join(", ")}`);
          break;
        case "video":
          out.push(`${prefix}[${labels.video}] ${b.attrs.title}`);
          break;
        case "embed":
          out.push(`${prefix}[${labels.embed}] ${b.attrs.title} (${b.attrs.provider})`);
          break;
      }
    }
  };
  visit(doc.content, "");
  return out;
}
