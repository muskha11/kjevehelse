import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { ArticleList } from "@/components/content/article-list";
import { Breadcrumbs } from "@/components/content/breadcrumbs";
import { Container } from "@/components/ui/container";
import { parsePage } from "@/components/ui/pagination";
import { oneOf, param } from "@/lib/search-params";
import { pageMetadata } from "@/lib/seo";
import { ARTICLE_SORTS, getCategories, listArticles } from "@/server/queries/articles";
import { redirectOrNotFound } from "@/server/redirects";

async function load(slug: string) {
  return (await getCategories()).find((c) => c.slug === slug) ?? null;
}

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/kategori/[slug]">): Promise<Metadata> {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const category = await load(slug);
  if (!category) return {};
  const t = await getTranslations("articles");
  return pageMetadata({
    title: category.seoTitle ?? category.name,
    description:
      category.seoDescription ?? category.description ?? t("categoryLead", { name: category.name }),
    path: `/kategori/${slug}`,
    noindex: Boolean(param(sp.q) || param(sp.sortering) || param(sp.side)),
  });
}

export default async function CategoryPage({
  params,
  searchParams,
}: PageProps<"/kategori/[slug]">) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const category = await load(slug);
  if (!category) return redirectOrNotFound();
  const q = param(sp.q);
  const sort = oneOf(sp.sortering, ARTICLE_SORTS, "newest");
  const page = parsePage(sp.side);
  const [t, result] = await Promise.all([
    getTranslations("articles"),
    listArticles({ q: q || undefined, category: slug, sort, page }),
  ]);
  return (
    <Container className="py-10">
      <Breadcrumbs
        items={[
          { name: t("title"), href: "/artikler" },
          { name: category.name, href: `/kategori/${slug}` },
        ]}
      />
      <header className="mb-8 max-w-3xl">
        <p className="mb-2 text-sm font-semibold tracking-wide text-primary uppercase">
          {t("category")}
        </p>
        <h1 className="text-3xl md:text-4xl">{category.name}</h1>
        <p className="mt-4 text-xl text-muted-foreground">
          {category.description ?? t("categoryLead", { name: category.name })}
        </p>
      </header>
      <ArticleList basePath={`/kategori/${slug}`} q={q} sort={sort} page={page} {...result} />
    </Container>
  );
}
