/** Block-level diff (LCS) for comparing two revisions as lists of text blocks. */

export type DiffOp = { type: "same" | "added" | "removed"; text: string };

const MAX_CELLS = 4_000_000;

export function diffBlocks(before: readonly string[], after: readonly string[]): DiffOp[] {
  const n = before.length;
  const m = after.length;
  // Huge documents: fall back to "all removed, all added" rather than an O(n·m) blow-up.
  if (n * m > MAX_CELLS) {
    return [
      ...before.map((text) => ({ type: "removed" as const, text })),
      ...after.map((text) => ({ type: "added" as const, text })),
    ];
  }
  const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i]![j] =
        before[i] === after[j]
          ? lcs[i + 1]![j + 1]! + 1
          : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
    }
  }
  const ops: DiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (before[i] === after[j]) {
      ops.push({ type: "same", text: before[i]! });
      i++;
      j++;
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) {
      ops.push({ type: "removed", text: before[i++]! });
    } else {
      ops.push({ type: "added", text: after[j++]! });
    }
  }
  while (i < n) ops.push({ type: "removed", text: before[i++]! });
  while (j < m) ops.push({ type: "added", text: after[j++]! });
  return ops;
}

export const hasChanges = (ops: readonly DiffOp[]) => ops.some((o) => o.type !== "same");
