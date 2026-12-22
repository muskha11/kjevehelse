import type { Metadata } from "next";

import { Breadcrumbs } from "@/components/content/breadcrumbs";
import { ContentHeader } from "@/components/content/content-header";
import { TableOfContents } from "@/components/content/table-of-contents";
import { RichText } from "@/components/rich-text/rich-text";
import { Container } from "@/components/ui/container";
import { extractHeadings, referencedMediaIds } from "@/lib/editor/analyze";
import { pageMetadata } from "@/lib/seo";
import { recordView } from "@/server/analytics";
import { getMediaMap } from "@/server/queries/media";
import { getPublishedPage } from "@/server/queries/pages";
import { redirectOrNotFound } from "@/server/redirects";

/** CMS-managed static pages (om-oss, personvern, …). Unknown or unpublished slugs → 404. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function load(slug: string) {
  return SLUG.test(slug) ? getPublishedPage(slug, "STATIC") : null;
}

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = await load(slug);
  if (!page) return {};
  return pageMetadata({
    title: page.seoTitle ?? page.title,
    description: page.seoDescription ?? page.summary,
    path: `/${slug}`,
  });
}

export default async function StaticPage({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  const page = await load(slug);
  if (!page) return redirectOrNotFound();
  const [media] = await Promise.all([
    getMediaMap(referencedMediaIds(page.content)),
    recordView(`/${slug}`),
  ]);
  return (
    <Container className="max-w-4xl py-10">
      <Breadcrumbs items={[{ name: page.title, href: `/${slug}` }]} />
      <ContentHeader title={page.title} lead={page.summary} updatedAt={page.updatedAt} />
      <TableOfContents entries={extractHeadings(page.content)} className="mb-8" />
      <RichText doc={page.content} media={media} className="max-w-3xl" />
    </Container>
  );
}
