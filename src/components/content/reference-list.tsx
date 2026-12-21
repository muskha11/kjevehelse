import { getTranslations } from "next-intl/server";

import type { ArticleDetail } from "@/server/queries/articles";

type Ref = ArticleDetail["references"][number];

/** Vancouver-style citation text (the convention in Norwegian medical journals). */
export function formatReference(r: Ref): string {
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

export async function ReferenceList({
  references,
  cited,
}: {
  references: Ref[];
  cited: ReadonlySet<string>;
}) {
  if (references.length === 0) return null;
  const t = await getTranslations("content");
  return (
    <section aria-labelledby="kilder" className="mt-12 border-t border-border pt-8">
      <h2 id="kilder" className="mb-4 text-xl">
        {t("references")}
      </h2>
      <ol className="list-decimal space-y-3 pl-6 text-base break-words">
        {references.map((r) => (
          <li key={r.key} id={`kilde-${r.number}`} className="scroll-mt-24">
            {formatReference(r)}{" "}
            {r.doi && (
              <a href={`https://doi.org/${encodeURI(r.doi)}`} rel="noopener noreferrer">
                {t("doi")}: {r.doi}
              </a>
            )}
            {r.pmid && (
              <>
                {" "}
                <a
                  href={`https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(r.pmid)}/`}
                  rel="noopener noreferrer"
                >
                  {t("pubmed")}
                </a>
              </>
            )}
            {!r.doi && !r.pmid && r.url && /^https?:\/\//.test(r.url) && (
              <a href={r.url} rel="noopener noreferrer">
                {r.url}
              </a>
            )}
            {cited.has(r.key) && (
              <>
                {" "}
                <a
                  href={`#kildehenvisning-${r.number}-1`}
                  aria-label={t("backToText")}
                  className="no-underline print:hidden"
                >
                  ↩
                </a>
              </>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
