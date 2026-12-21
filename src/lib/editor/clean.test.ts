import { describe, expect, it } from "vitest";

import { cleanEditorJson, parseEmbedUrl } from "./clean";
import { parseDoc } from "./schema";

describe("cleanEditorJson", () => {
  it("makes TipTap output valid for the stored schema", () => {
    const tiptap = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2, textAlign: null },
          content: [{ type: "text", text: "Hei" }],
        },
        {
          type: "orderedList",
          attrs: { start: 1, type: null },
          content: [{ type: "listItem", content: [{ type: "paragraph" }] }],
        },
        {
          type: "image",
          attrs: {
            mediaId: "abcdefghijklmnopqrstuvw",
            alt: "Kjeve",
            decorative: false,
            caption: null,
            align: "center",
          },
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "lenke",
              marks: [
                {
                  type: "link",
                  attrs: { href: "https://a.no", target: "_blank", rel: null, class: null },
                },
              ],
            },
          ],
        },
      ],
    };
    expect(() => parseDoc(tiptap)).toThrow();
    expect(() => parseDoc(cleanEditorJson(tiptap))).not.toThrow();
  });
});

describe("parseEmbedUrl", () => {
  it("accepts YouTube and Vimeo links only", () => {
    expect(parseEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s")).toEqual({
      provider: "youtube",
      videoId: "dQw4w9WgXcQ",
      start: 42,
    });
    expect(parseEmbedUrl("https://youtu.be/dQw4w9WgXcQ")).toMatchObject({ videoId: "dQw4w9WgXcQ" });
    expect(parseEmbedUrl("https://vimeo.com/76979871")).toEqual({
      provider: "vimeo",
      videoId: "76979871",
    });
    expect(parseEmbedUrl("https://evil.example/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(parseEmbedUrl("javascript:alert(1)")).toBeNull();
    expect(parseEmbedUrl("https://www.youtube.com/watch?v=short")).toBeNull();
  });
});
