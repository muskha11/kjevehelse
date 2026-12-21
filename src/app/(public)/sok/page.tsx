import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { SearchBox } from "@/components/search/search-box";
import { Container } from "@/components/ui/container";
import { splitHighlight } from "@/lib/highlight";
import { dynamicRoute } from "@/lib/route";
import { param } from "@/lib/search-params";
import { limitRequest } from "@/server/rate-limit";
import { search } from "@/server/search/search";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("search");
  return { title: t("title"), robots: { index: false, follow: true } };
}

export default async function SearchPage({ searchParams }: PageProps<"/sok">) {
  const sp = await searchParams;
  const q = param(sp.q, 200);
  const t = await getTranslations();
  const limited = q ? !(await limitRequest("search")).ok : false;
  const hits = q && !limited ? await search(q) : [];
  const typeLabel = {
    article: t("search.typeArticle"),
    topic: t("search.typeTopic"),
    page: t("search.typePage"),
    faq: t("search.typeFaq"),
  } as const;

  return (
    <Container className="max-w-3xl py-10">
      <h1 className="mb-6 text-3xl md:text-4xl">{t("search.title")}</h1>
      <SearchBox defaultValue={q} autoFocus={!q} />
      <div className="mt-8" aria-live="polite">
        {!q ? (
          <p className="text-muted-foreground">{t("search.prompt")}</p>
        ) : limited ? (
          <p role="alert">{t("errors.rateLimited")}</p>
        ) : q.length < 2 ? (
          <p>{t("search.tooShort")}</p>
        ) : (
          <>
            <h2 className="mb-4 text-xl">{t("search.results", { count: hits.length, q })}</h2>
            {hits.length === 0 ? (
              <p>
                {t.rich("search.empty", {
                  link: (chunks) => <Link href="/kunnskap">{chunks}</Link>,
                })}
              </p>
            ) : (
              <ol className="space-y-6">
                {hits.map((h) => (
                  <li key={h.href}>
                    <p className="text-sm font-semibold text-primary">{typeLabel[h.type]}</p>
                    <h3 className="text-lg">
                      <Link href={dynamicRoute(h.href)}>{h.title}</Link>
                    </h3>
                    <p className="mt-1 text-muted-foreground">
                      {splitHighlight(h.snippet).map((s, i) =>
                        s.match ? (
                          <mark
                            key={i}
                            className="rounded bg-warning px-0.5 text-warning-foreground"
                          >
                            {s.text}
                          </mark>
                        ) : (
                          s.text
                        ),
                      )}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </div>
    </Container>
  );
}
