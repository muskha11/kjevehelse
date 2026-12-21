import { describe, expect, it } from "vitest";

import { HL_START, HL_STOP, splitHighlight } from "./highlight";

describe("splitHighlight", () => {
  it("splits marked and unmarked text", () => {
    expect(splitHighlight(`før ${HL_START}treff${HL_STOP} etter`)).toEqual([
      { text: "før ", match: false },
      { text: "treff", match: true },
      { text: " etter", match: false },
    ]);
  });

  it("keeps markup-like text as plain text", () => {
    const segs = splitHighlight(`<script>${HL_START}x${HL_STOP}</script>`);
    expect(segs.map((s) => s.text).join("")).toBe("<script>x</script>");
  });
});
