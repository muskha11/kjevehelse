import "server-only";

import { unstable_cache } from "next/cache";

import type { DocNode } from "@/lib/editor/schema";

import { TAGS } from "../cache-tags";
import { db } from "../db";
import { readDoc } from "./doc";

/** unstable_cache serialises results as JSON, so dates travel as ISO strings. */
export type PublishedPage = {
  id: string;
  slug: string;
  kind: "TOPIC" | "STATIC";
  icon: string | null;
  title: string;
  summary: string;
  seoTitle: string | null;
  seoDescription: string | null;
  content: DocNode;
  medicallyReviewedAt: string | null;
  reviewedByName: string | null;
  updatedAt: string;
};

export function getPublishedPage(slug: string, kind: "TOPIC" | "STATIC") {
  return unstable_cache(
    async (): Promise<PublishedPage | null> => {
      const page = await db.page.findFirst({
        where: { slug, kind, status: "PUBLISHED" },
        include: { publishedRevision: true },
      });
      const rev = page?.publishedRevision;
      if (!page || !rev) return null;
      return {
        id: page.id,
        slug: page.slug,
        kind: page.kind,
        icon: page.icon,
        title: rev.title,
        summary: rev.summary,
        seoTitle: rev.seoTitle,
        seoDescription: rev.seoDescription,
        content: readDoc(rev.content, `page:${slug}`),
        medicallyReviewedAt: page.medicallyReviewedAt?.toISOString() ?? null,
        reviewedByName: page.reviewedByName,
        updatedAt: rev.createdAt.toISOString(),
      };
    },
    ["page", kind, slug],
    { tags: [TAGS.pages, TAGS.page(slug)], revalidate: 3600 },
  )();
}

export type PageListItem = {
  slug: string;
  icon: string | null;
  title: string;
  summary: string;
  updatedAt: string;
};

export const getPublishedPages = unstable_cache(
  async (kind: "TOPIC" | "STATIC"): Promise<PageListItem[]> => {
    const pages = await db.page.findMany({
      where: { kind, status: "PUBLISHED", publishedRevisionId: { not: null } },
      orderBy: { sortOrder: "asc" },
      select: {
        slug: true,
        icon: true,
        publishedRevision: { select: { title: true, summary: true, createdAt: true } },
      },
    });
    return pages.flatMap((p) =>
      p.publishedRevision
        ? [
            {
              slug: p.slug,
              icon: p.icon,
              title: p.publishedRevision.title,
              summary: p.publishedRevision.summary,
              updatedAt: p.publishedRevision.createdAt.toISOString(),
            },
          ]
        : [],
    );
  },
  ["published-pages"],
  { tags: [TAGS.pages], revalidate: 3600 },
);
