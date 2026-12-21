/** Vancouver-style citation text (the convention in Norwegian medical journals). */
export function formatReferenceText(r: {
  authors: string;
  title: string;
  journal?: string | null;
  year?: number | null;
  volume?: string | null;
  issue?: string | null;
  pages?: string | null;
}): string {
  const journal = r.journal ? ` ${r.journal}.` : "";
  const year = r.year ? ` ${r.year}` : "";
  const vol = r.volume ? `;${r.volume}` : "";
  const issue = r.issue ? `(${r.issue})` : "";
  const pages = r.pages ? `:${r.pages}` : "";
  const tail = year || vol || pages ? `${year}${vol}${issue}${pages}.` : "";
  return `${r.authors}. ${r.title.replace(/\.$/, "")}.${journal}${tail}`
    .replace(/\s+/g, " ")
    .trim();
}

/** Orders references by first citation in the text (uncited ones last) and numbers them from 1. */
export function numberReferences<T extends { key: string }>(
  order: readonly string[],
  refs: readonly T[],
): (T & { number: number })[] {
  const rank = (key: string) => {
    const i = order.indexOf(key);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  return [...refs]
    .sort((x, y) => rank(x.key) - rank(y.key))
    .map((r, i) => ({ ...r, number: i + 1 }));
}
