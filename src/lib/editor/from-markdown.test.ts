import { describe, expect, it } from "vitest";

import { citationOrder, docToPlainText, extractHeadings, wordCount } from "./analyze";
import { markdownToDoc } from "./from-markdown";

describe("markdownToDoc", () => {
  const doc = markdownToDoc(`## Første del

Tekst med **fet** og *kursiv* og [lenke](/kunnskap).

- punkt en
- punkt to

:::warning
Viktig!
:::

| A | B |
|---|---|
| 1 | 2 |

## Første del
`);

  it("builds headings, lists, callouts and tables", () => {
    expect(doc.content.map((b) => b.type)).toEqual([
      "heading",
      "paragraph",
      "bulletList",
      "callout",
      "table",
      "heading",
    ]);
  });

  it("parses inline marks", () => {
    const para = doc.content[1];
    expect(para?.type).toBe("paragraph");
    if (para?.type !== "paragraph") return;
    const marks = para.content?.flatMap((n) => (n.type === "text" ? (n.marks ?? []) : [])) ?? [];
    expect(marks.map((m) => m.type)).toEqual(["bold", "italic", "link"]);
  });

  it("creates unique heading anchors", () => {
    expect(extractHeadings(doc).map((h) => h.id)).toEqual(["forste-del", "forste-del-2"]);
  });

  it("extracts plain text and counts words", () => {
    const text = docToPlainText(doc);
    expect(text).toContain("Tekst med fet og kursiv og lenke.");
    expect(wordCount(text)).toBeGreaterThan(10);
  });

  it("orders citations by first appearance", () => {
    const withCitations = {
      type: "doc" as const,
      content: [
        {
          type: "paragraph" as const,
          content: [
            { type: "citation" as const, attrs: { refKey: "b" } },
            { type: "citation" as const, attrs: { refKey: "a" } },
            { type: "citation" as const, attrs: { refKey: "b" } },
          ],
        },
      ],
    };
    expect(citationOrder(withCitations)).toEqual(["b", "a"]);
  });

  it("parses [^key] citations without confusing them with links", () => {
    const d = markdownToDoc("Påstand[^smith2020] og [lenke](/a) og igjen[^lee].");
    expect(citationOrder(d)).toEqual(["smith2020", "lee"]);
    const para = d.content[0];
    expect(
      para?.type === "paragraph" &&
        para.content?.some((n) => n.type === "text" && n.marks?.[0]?.type === "link"),
    ).toBe(true);
  });
});
