import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Breadcrumbs } from "@/components/content/breadcrumbs";
import { ContentHeader } from "@/components/content/content-header";
import { FeedbackWidget } from "@/components/content/feedback-widget";
import { HealthDisclaimer } from "@/components/content/health-disclaimer";
import { TableOfContents } from "@/components/content/table-of-contents";
import { RichText } from "@/components/rich-text/rich-text";
import { JsonLd } from "@/components/seo/json-ld";
import { Container } from "@/components/ui/container";
import { env } from "@/env";
import { extractHeadings, referencedMediaIds } from "@/lib/editor/analyze";
import { absoluteUrl, pageMetadata } from "@/lib/seo";
import { recordView } from "@/server/analytics";
import { getMediaMap } from "@/server/queries/media";
import { getPublishedPage, getPublishedPages } from "@/server/queries/pages";
import { getSettings } from "@/server/settings";
import { redirectOrNotFound } from "@/server/redirects";

export async function generateMetadata({
  params,
}: PageProps<"/kunnskap/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPublishedPage(slug, "TOPIC");
  if (!page) return {};
  return pageMetadata({
    title: page.seoTitle ?? page.title,
    description: page.seoDescription ?? page.summary,
    path: `/kunnskap/${slug}`,
    type: "article",
    modifiedTime: page.medicallyReviewedAt ?? page.updatedAt,
  });
}

export default async function TopicPage({ params }: PageProps<"/kunnskap/[slug]">) {
  const { slug } = await params;
  const [page, topics, t, site] = await Promise.all([
    getPublishedPage(slug, "TOPIC"),
    getPublishedPages("TOPIC"),
    getTranslations(),
    getSettings("site"),
  ]);
  if (!page) return redirectOrNotFound();
  const [media] = await Promise.all([
    getMediaMap(referencedMediaIds(page.content)),
    recordView(`/kunnskap/${slug}`),
  ]);
  const index = topics.findIndex((x) => x.slug === slug);
  const prev = index > 0 ? topics[index - 1] : undefined;
  const next = index >= 0 ? topics[index + 1] : undefined;
  const url = absoluteUrl(env.APP_URL, `/kunnskap/${slug}`);

  return (
    <Container className="py-10">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "MedicalWebPage",
          name: page.title,
          description: page.summary,
          url,
          inLanguage: "nb-NO",
          ...(page.medicallyReviewedAt && { lastReviewed: page.medicallyReviewedAt.slice(0, 10) }),
          ...(page.reviewedByName && {
            reviewedBy: { "@type": "Person", name: page.reviewedByName },
          }),
          audience: { "@type": "PeopleAudience", audienceType: "Patient" },
          publisher: { "@type": "Organization", name: site.name, url: env.APP_URL },
        }}
      />
      <Breadcrumbs
        items={[
          { name: t("knowledge.title"), href: "/kunnskap" },
          { name: page.title, href: `/kunnskap/${slug}` },
        ]}
      />
      <ContentHeader
        title={page.title}
        lead={page.summary}
        eyebrow={t("knowledge.title")}
        reviewedAt={page.medicallyReviewedAt}
        reviewerName={page.reviewedByName}
        updatedAt={page.updatedAt}
      />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="max-w-3xl min-w-0">
          <TableOfContents
            id="toc-inline"
            entries={extractHeadings(page.content)}
            className="mb-8 lg:hidden"
          />
          <RichText doc={page.content} media={media} />
          <HealthDisclaimer />
          <FeedbackWidget kind="page" id={page.id} />
          {(prev || next) && (
            <nav
              aria-label={t("knowledge.title")}
              className="mt-10 grid gap-4 border-t border-border pt-8 sm:grid-cols-2 print:hidden"
            >
              {prev && (
                <Link
                  href={`/kunnskap/${prev.slug}`}
                  rel="prev"
                  className="rounded-xl border border-border p-4 no-underline hover:border-primary"
                >
                  <span className="block text-sm text-muted-foreground">
                    ← {t("pagination.previous")}
                  </span>
                  <span className="font-semibold">{prev.title}</span>
                </Link>
              )}
              {next && (
                <Link
                  href={`/kunnskap/${next.slug}`}
                  rel="next"
                  className="rounded-xl border border-border p-4 text-right no-underline hover:border-primary sm:col-start-2"
                >
                  <span className="block text-sm text-muted-foreground">
                    {t("pagination.next")} →
                  </span>
                  <span className="font-semibold">{next.title}</span>
                </Link>
              )}
            </nav>
          )}
        </div>
        <aside className="hidden lg:block print:hidden">
          <div className="sticky top-24">
            <TableOfContents entries={extractHeadings(page.content)} />
          </div>
        </aside>
      </div>
    </Container>
  );
}
