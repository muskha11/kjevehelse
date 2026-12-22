import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { ArticleCard } from "@/components/content/article-card";
import { Breadcrumbs } from "@/components/content/breadcrumbs";
import { ContentHeader } from "@/components/content/content-header";
import { FeedbackWidget } from "@/components/content/feedback-widget";
import { HealthDisclaimer } from "@/components/content/health-disclaimer";
import { ReferenceList } from "@/components/content/reference-list";
import { TableOfContents } from "@/components/content/table-of-contents";
import { RichText } from "@/components/rich-text/rich-text";
import { JsonLd } from "@/components/seo/json-ld";
import { Container } from "@/components/ui/container";
import { env } from "@/env";
import { citationOrder, extractHeadings, referencedMediaIds } from "@/lib/editor/analyze";
import { absoluteUrl, pageMetadata } from "@/lib/seo";
import { recordView } from "@/server/analytics";
import { getArticleBySlug, getRelatedArticles } from "@/server/queries/articles";
import { getMediaMap } from "@/server/queries/media";
import { getSettings } from "@/server/settings";
import { redirectOrNotFound } from "@/server/redirects";

export async function generateMetadata({
  params,
}: PageProps<"/artikler/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const a = await getArticleBySlug(slug);
  if (!a) return {};
  return pageMetadata({
    title: a.title,
    description: a.summary,
    path: `/artikler/${slug}`,
    type: "article",
    publishedTime: a.publishedAt,
    modifiedTime: a.medicallyReviewedAt ?? a.updatedAt,
    authors: [a.author.name],
  });
}

export default async function ArticlePage({ params }: PageProps<"/artikler/[slug]">) {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);
  if (!article) return redirectOrNotFound();
  const [t, site, media, related] = await Promise.all([
    getTranslations(),
    getSettings("site"),
    getMediaMap(referencedMediaIds(article.content)),
    getRelatedArticles(article),
    recordView(`/artikler/${slug}`, article.id),
  ]);
  const cited = new Set(citationOrder(article.content));
  const citations = new Map(
    article.references.filter((r) => cited.has(r.key)).map((r) => [r.key, r.number]),
  );
  const headings = extractHeadings(article.content);
  const url = absoluteUrl(env.APP_URL, `/artikler/${slug}`);
  const profession = article.author.profile
    ? t(`professions.${article.author.profile.profession}`)
    : null;

  const byline = (
    <p className="text-base">
      {t("content.writtenBy")}{" "}
      {article.author.profile ? (
        <Link
          href={`/fagpersoner/${article.author.profile.slug}`}
          rel="author"
          className="font-semibold"
        >
          {article.author.name}
        </Link>
      ) : (
        <span className="font-semibold">{article.author.name}</span>
      )}
      {profession && (
        <span className="text-muted-foreground">
          , {article.author.profile?.title ?? profession}
        </span>
      )}
    </p>
  );

  return (
    <Container className="py-10">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": ["Article", "MedicalWebPage"],
          headline: article.title,
          description: article.summary,
          url,
          mainEntityOfPage: url,
          inLanguage: "nb-NO",
          ...(article.publishedAt && { datePublished: article.publishedAt }),
          dateModified: article.medicallyReviewedAt ?? article.updatedAt,
          ...(article.medicallyReviewedAt && {
            lastReviewed: article.medicallyReviewedAt.slice(0, 10),
          }),
          ...(article.reviewerName && {
            reviewedBy: { "@type": "Person", name: article.reviewerName },
          }),
          author: {
            "@type": "Person",
            name: article.author.name,
            ...(profession && { jobTitle: profession }),
            ...(article.author.profile && {
              url: absoluteUrl(env.APP_URL, `/fagpersoner/${article.author.profile.slug}`),
            }),
          },
          publisher: { "@type": "Organization", name: site.name, url: env.APP_URL },
          ...(article.references.length && {
            citation: article.references.map((r) => ({
              "@type": "CreativeWork",
              name: r.title,
              author: r.authors,
              ...(r.doi && { url: `https://doi.org/${r.doi}` }),
            })),
          }),
        }}
      />
      <Breadcrumbs
        items={[
          { name: t("articles.title"), href: "/artikler" },
          ...(article.category
            ? [{ name: article.category.name, href: `/kategori/${article.category.slug}` }]
            : []),
          { name: article.title, href: `/artikler/${slug}` },
        ]}
      />
      <ContentHeader
        title={article.title}
        lead={article.summary}
        eyebrow={
          article.category ? (
            <Link href={`/kategori/${article.category.slug}`} className="no-underline">
              {article.category.name}
            </Link>
          ) : undefined
        }
        byline={byline}
        reviewedAt={article.medicallyReviewedAt}
        reviewerName={article.reviewerName}
        publishedAt={article.publishedAt}
        readingMinutes={article.readingMinutes}
      />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <article className="max-w-3xl min-w-0">
          <TableOfContents id="toc-inline" entries={headings} className="mb-8 lg:hidden" />
          <RichText doc={article.content} media={media} citations={citations} />
          {article.disclosure && (
            <section
              aria-labelledby="disclosure"
              className="mt-10 rounded-xl bg-surface-sunken p-5 text-base"
            >
              <h2 id="disclosure" className="mb-2 text-base font-semibold">
                {t("content.disclosure")}
              </h2>
              <p>{article.disclosure}</p>
            </section>
          )}
          {article.tags.length > 0 && (
            <section aria-labelledby="tags" className="mt-8">
              <h2 id="tags" className="sr-only">
                {t("content.tags")}
              </h2>
              <ul className="flex flex-wrap gap-2">
                {article.tags.map((tag) => (
                  <li key={tag.slug}>
                    <Link
                      href={`/emne/${tag.slug}`}
                      className="inline-flex min-h-9 items-center rounded-full bg-primary-soft px-3 text-sm font-semibold text-primary-soft-foreground no-underline"
                    >
                      {tag.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <ReferenceList references={article.references} cited={cited} />
          <HealthDisclaimer />
          <FeedbackWidget kind="article" id={article.id} />
        </article>
        <aside className="hidden lg:block print:hidden">
          <div className="sticky top-24">
            <TableOfContents entries={headings} />
          </div>
        </aside>
      </div>
      {related.length > 0 && (
        <section
          aria-labelledby="related"
          className="mt-16 border-t border-border pt-10 print:hidden"
        >
          <h2 id="related" className="mb-6 text-2xl">
            {t("content.related")}
          </h2>
          <ul className="grid gap-6 md:grid-cols-3">
            {related.map((a) => (
              <li key={a.id}>
                <ArticleCard article={a} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </Container>
  );
}
