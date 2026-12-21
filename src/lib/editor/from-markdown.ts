import { type BlockNode, type DocNode, type InlineNode, type Mark, parseDoc } from "./schema";

/**
 * Converts a small, predictable Markdown subset into a validated editor document.
 * Used for seed content and the admin "import Markdown" helper. Supported:
 *   ## / ### / #### headings, paragraphs, "- " and "1. " lists, "> " quotes,
 *   :::info|warning|tip … ::: callouts, --- rules, pipe tables,
 *   **bold**, *italic*, [text](url), [^refkey] citations.
 */

const INLINE_RE =
  /(\*\*([^*]+)\*\*|\*([^*]+)\*|\[\^([a-z0-9_-]{1,40})\]|\[([^\]]+)\]\(([^)\s]+)\))/gi;

export function parseInline(text: string, outer: Mark[] = []): InlineNode[] {
  const out: InlineNode[] = [];
  let last = 0;
  const push = (t: string, marks: Mark[]) => {
    if (!t) return;
    out.push(marks.length ? { type: "text", text: t, marks } : { type: "text", text: t });
  };
  for (const m of text.matchAll(INLINE_RE)) {
    const idx = m.index ?? 0;
    push(text.slice(last, idx), outer);
    if (m[2] !== undefined) out.push(...parseInline(m[2], [...outer, { type: "bold" }]));
    else if (m[3] !== undefined) out.push(...parseInline(m[3], [...outer, { type: "italic" }]));
    else if (m[4] !== undefined) out.push({ type: "citation", attrs: { refKey: m[4] } });
    else if (m[5] !== undefined && m[6] !== undefined)
      push(m[5], [...outer, { type: "link", attrs: { href: m[6] } }]);
    last = idx + m[0].length;
  }
  push(text.slice(last), outer);
  return out;
}

function paragraph(text: string): BlockNode {
  const content = parseInline(text.trim());
  return content.length ? { type: "paragraph", content } : { type: "paragraph" };
}

function splitRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());
}

function parseBlocks(lines: string[]): BlockNode[] {
  const blocks: BlockNode[] = [];
  let i = 0;
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push(paragraph(para.join(" ")));
    para = [];
  };

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (!trimmed) {
      flush();
      i++;
      continue;
    }

    const heading = /^(#{2,4})\s+(.*)$/.exec(trimmed);
    if (heading) {
      flush();
      const level = heading[1]!.length as 2 | 3 | 4;
      blocks.push({ type: "heading", attrs: { level }, content: parseInline(heading[2]!) });
      i++;
      continue;
    }

    if (trimmed === "---") {
      flush();
      blocks.push({ type: "horizontalRule" });
      i++;
      continue;
    }

    const callout = /^:::(info|warning|tip)\s*$/.exec(trimmed);
    if (callout) {
      flush();
      const inner: string[] = [];
      i++;
      while (i < lines.length && lines[i]!.trim() !== ":::") inner.push(lines[i++]!);
      i++; // closing :::
      blocks.push({
        type: "callout",
        attrs: { variant: callout[1] as "info" | "warning" | "tip" },
        content: parseBlocks(inner),
      });
      continue;
    }

    if (trimmed.startsWith(">")) {
      flush();
      const inner: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith(">"))
        inner.push(lines[i++]!.trim().replace(/^>\s?/, ""));
      blocks.push({ type: "blockquote", content: parseBlocks(inner) });
      continue;
    }

    if (/^[-*]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      flush();
      const ordered = /^\d+\.\s+/.test(trimmed);
      const re = ordered ? /^\d+\.\s+/ : /^[-*]\s+/;
      const items: string[] = [];
      while (i < lines.length && re.test(lines[i]!.trim())) {
        items.push(lines[i++]!.trim().replace(re, ""));
      }
      const content = items.map((t) => ({ type: "listItem" as const, content: [paragraph(t)] }));
      blocks.push(ordered ? { type: "orderedList", content } : { type: "bulletList", content });
      continue;
    }

    if (trimmed.startsWith("|")) {
      flush();
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.trim().startsWith("|")) {
        const row = splitRow(lines[i++]!);
        if (row.every((c) => /^:?-{3,}:?$/.test(c))) continue; // separator row
        rows.push(row);
      }
      blocks.push({
        type: "table",
        content: rows.map((cells, r) => ({
          type: "tableRow",
          content: cells.map((c) => ({
            type: r === 0 ? ("tableHeader" as const) : ("tableCell" as const),
            content: [paragraph(c)],
          })),
        })),
      });
      continue;
    }

    para.push(trimmed);
    i++;
  }
  flush();
  return blocks;
}

export function markdownToDoc(markdown: string): DocNode {
  const doc: DocNode = {
    type: "doc",
    content: parseBlocks(markdown.replace(/\r\n/g, "\n").split("\n")),
  };
  return parseDoc(doc);
}
