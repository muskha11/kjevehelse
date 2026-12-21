import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { ArticleList } from "@/components/content/article-list";
import { Breadcrumbs } from "@/components/content/breadcrumbs";
import { parsePage } from "@/components/ui/pagination";
import { Container } from "@/components/ui/container";
import { oneOf, param } from "@/lib/search-params";
import { pageMetadata } from "@/lib/seo";
import { recordView } from "@/server/analytics";
import { ARTICLE_SORTS, getCategories, listArticles } from "@/server/queries/articles";

export async function generateMetadata({
  searchParams,
}: PageProps<"/artikler">): Promise<Metadata> {
  const sp = await searchParams;
  const t = await getTranslations("articles");
  // Filtered and paginated variants are not separate documents for search engines.
  const filtered = Boolean(
    param(sp.q) || param(sp.kategori) || param(sp.sortering) || param(sp.side),
  );
  return pageMetadata({
    title: t("title"),
    description: t("lead"),
    path: "/artikler",
    noindex: filtered,
  });
}

export default async function ArticlesPage({ searchParams }: PageProps<"/artikler">) {
  const sp = await searchParams;
  const q = param(sp.q);
  const category = param(sp.kategori) || undefined;
  const sort = oneOf(sp.sortering, ARTICLE_SORTS, "newest");
  const page = parsePage(sp.side);
  const [t, categories, result] = await Promise.all([
    getTranslations("articles"),
    getCategories(),
    listArticles({ q: q || undefined, category, sort, page }),
  ]);
  await recordView("/artikler");
  return (
    <Container className="py-10">
      <Breadcrumbs items={[{ name: t("title"), href: "/artikler" }]} />
      <header className="mb-8 max-w-3xl">
        <h1 className="text-3xl md:text-4xl">{t("title")}</h1>
        <p className="mt-4 text-xl text-muted-foreground">{t("lead")}</p>
      </header>
      <ArticleList
        basePath="/artikler"
        q={q}
        sort={sort}
        page={page}
        {...result}
        categories={categories.map((c) => ({
          slug: c.slug,
          name: c.name,
          count: c._count.articles,
        }))}
        category={category}
      />
    </Container>
  );
}
