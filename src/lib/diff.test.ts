import { describe, expect, it } from "vitest";

import { diffBlocks, hasChanges } from "./diff";

describe("diffBlocks", () => {
  it("marks insertions, deletions and unchanged blocks in order", () => {
    expect(diffBlocks(["a", "b", "c"], ["a", "x", "c", "d"])).toEqual([
      { type: "same", text: "a" },
      { type: "removed", text: "b" },
      { type: "added", text: "x" },
      { type: "same", text: "c" },
      { type: "added", text: "d" },
    ]);
  });

  it("handles empty sides", () => {
    expect(diffBlocks([], ["a"])).toEqual([{ type: "added", text: "a" }]);
    expect(hasChanges(diffBlocks(["a"], ["a"]))).toBe(false);
  });
});
