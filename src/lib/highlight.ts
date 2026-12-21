/**
 * Postgres ts_headline marks matches with these control characters instead of HTML tags,
 * so snippets are never parsed as markup. `splitHighlight` turns them into segments.
 */
export const HL_START = "\u0002";
export const HL_STOP = "\u0003";

export type Segment = { text: string; match: boolean };

export function splitHighlight(snippet: string): Segment[] {
  const out: Segment[] = [];
  let match = false;
  let buf = "";
  for (const ch of snippet) {
    if (ch === HL_START || ch === HL_STOP) {
      if (buf) out.push({ text: buf, match });
      buf = "";
      match = ch === HL_START;
    } else buf += ch;
  }
  if (buf) out.push({ text: buf, match });
  return out;
}
