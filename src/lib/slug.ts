/**
 * URL slugs in readable Norwegian: æ → ae, ø → o, å → a, other diacritics removed.
 * Examples: "Kjeveøvelser for nybegynnere" → "kjeveovelser-for-nybegynnere".
 */
const REPLACEMENTS: Record<string, string> = {
  æ: "ae",
  ø: "o",
  å: "a",
  Æ: "ae",
  Ø: "o",
  Å: "a",
  ß: "ss",
};

export function slugify(input: string, maxLength = 80): string {
  const replaced = input.replace(/[æøåÆØÅß]/g, (c) => REPLACEMENTS[c] ?? c);
  const slug = replaced
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length <= maxLength) return slug;
  const cut = slug.slice(0, maxLength);
  const lastDash = cut.lastIndexOf("-");
  return lastDash > maxLength / 2 ? cut.slice(0, lastDash) : cut;
}

export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
