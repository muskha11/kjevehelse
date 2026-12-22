import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { ArticleList } from "@/components/content/article-list";
import { Breadcrumbs } from "@/components/content/breadcrumbs";
import { Container } from "@/components/ui/container";
import { parsePage } from "@/components/ui/pagination";
import { oneOf, param } from "@/lib/search-params";
import { pageMetadata } from "@/lib/seo";
import { ARTICLE_SORTS, getTag, listArticles } from "@/server/queries/articles";
import { redirectOrNotFound } from "@/server/redirects";

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/emne/[slug]">): Promise<Metadata> {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const tag = await getTag(slug);
  if (!tag) return {};
  const t = await getTranslations("articles");
  return pageMetadata({
    title: tag.seoTitle ?? tag.name,
    description: tag.seoDescription ?? tag.description ?? t("tagLead", { name: tag.name }),
    path: `/emne/${slug}`,
    noindex: Boolean(param(sp.q) || param(sp.sortering) || param(sp.side)),
  });
}

export default async function TagPage({ params, searchParams }: PageProps<"/emne/[slug]">) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const tag = await getTag(slug);
  if (!tag) return redirectOrNotFound();
  const q = param(sp.q);
  const sort = oneOf(sp.sortering, ARTICLE_SORTS, "newest");
  const page = parsePage(sp.side);
  const [t, result] = await Promise.all([
    getTranslations("articles"),
    listArticles({ q: q || undefined, tag: slug, sort, page }),
  ]);
  return (
    <Container className="py-10">
      <Breadcrumbs
        items={[
          { name: t("title"), href: "/artikler" },
          { name: tag.name, href: `/emne/${slug}` },
        ]}
      />
      <header className="mb-8 max-w-3xl">
        <p className="mb-2 text-sm font-semibold tracking-wide text-primary uppercase">
          {t("tag")}
        </p>
        <h1 className="text-3xl md:text-4xl">{tag.name}</h1>
        <p className="mt-4 text-xl text-muted-foreground">
          {tag.description ?? t("tagLead", { name: tag.name })}
        </p>
      </header>
      <ArticleList basePath={`/emne/${slug}`} q={q} sort={sort} page={page} {...result} />
    </Container>
  );
}
