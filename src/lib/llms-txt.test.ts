import { describe, expect, it } from "vitest";

import { renderLlmsTxt } from "./llms-txt";

describe("renderLlmsTxt", () => {
  it("keeps the structure when content has line breaks and brackets, and skips empty sections", () => {
    const text = renderLlmsTxt({
      name: "Navn",
      summary: "Første linje\n# ikke en overskrift",
      notes: ["Merknad"],
      sections: [
        { title: "Tom", links: [] },
        {
          title: "Artikler",
          links: [
            { title: "Klikk [1]", url: "https://example.no/a", description: "En\nto" },
            { title: "Uten", url: "https://example.no/b" },
          ],
        },
      ],
    });
    expect(text).toBe(
      "# Navn\n\n> Første linje # ikke en overskrift\n\nMerknad\n\n## Artikler\n\n" +
        "- [Klikk \\[1\\]](https://example.no/a): En to\n- [Uten](https://example.no/b)\n",
    );
  });
});
