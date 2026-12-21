import { describe, expect, it } from "vitest";

import { docSchema, parseDoc, shortDocSchema } from "./schema";

const p = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });

describe("docSchema", () => {
  it("accepts a well-formed document", () => {
    const doc = {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Hei" }] },
        p("Tekst"),
        { type: "callout", attrs: { variant: "tip" }, content: [p("Tips")] },
      ],
    };
    expect(() => parseDoc(doc)).not.toThrow();
  });

  it("rejects unknown node types such as raw HTML", () => {
    expect(
      docSchema.safeParse({ type: "doc", content: [{ type: "html", html: "<script>" }] }).success,
    ).toBe(false);
  });

  it("rejects H1 headings (reserved for the title)", () => {
    const doc = { type: "doc", content: [{ type: "heading", attrs: { level: 1 }, content: [] }] };
    expect(docSchema.safeParse(doc).success).toBe(false);
  });

  it.each(["javascript:alert(1)", "data:text/html,x", "//evil.example", "vbscript:x"])(
    "rejects unsafe link %s",
    (href) => {
      const doc = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href } }] }],
          },
        ],
      };
      expect(docSchema.safeParse(doc).success).toBe(false);
    },
  );

  it("accepts https, relative, anchor and mailto links", () => {
    for (const href of ["https://example.no", "/kunnskap", "#ref", "mailto:post@example.no"]) {
      const doc = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href } }] }],
          },
        ],
      };
      expect(docSchema.safeParse(doc).success, href).toBe(true);
    }
  });

  it("strips unknown attributes instead of passing them through", () => {
    const doc = parseDoc({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "x" }], attrs: { onclick: "x" } },
      ],
    });
    expect(doc.content[0]).not.toHaveProperty("attrs");
  });

  it("requires alt text unless the image is decorative", () => {
    const img = (attrs: object) => ({ type: "doc", content: [{ type: "image", attrs }] });
    const mediaId = "cm0abcdefghijklmnopqrstuv";
    expect(docSchema.safeParse(img({ mediaId, alt: "" })).success).toBe(false);
    expect(docSchema.safeParse(img({ mediaId, alt: "", decorative: true })).success).toBe(true);
    expect(docSchema.safeParse(img({ mediaId, alt: "Kjeveleddet sett fra siden" })).success).toBe(
      true,
    );
  });

  it("only allows embeds with valid provider ids", () => {
    const embed = (attrs: object) => ({ type: "doc", content: [{ type: "embed", attrs }] });
    expect(
      docSchema.safeParse(embed({ provider: "youtube", videoId: "dQw4w9WgXcQ", title: "Video" }))
        .success,
    ).toBe(true);
    expect(
      docSchema.safeParse(embed({ provider: "youtube", videoId: 'x" onerror=', title: "Video" }))
        .success,
    ).toBe(false);
    expect(
      docSchema.safeParse(embed({ provider: "vimeo", videoId: "abc", title: "Video" })).success,
    ).toBe(false);
  });

  it("short documents reject media and tables", () => {
    const doc = {
      type: "doc",
      content: [{ type: "horizontalRule" }, { type: "table", content: [] }],
    };
    expect(shortDocSchema.safeParse(doc).success).toBe(false);
    expect(shortDocSchema.safeParse({ type: "doc", content: [p("ok")] }).success).toBe(true);
  });
});
