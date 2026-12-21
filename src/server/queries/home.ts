import "server-only";

import { unstable_cache } from "next/cache";

import { TAGS } from "../cache-tags";
import { db } from "../db";

export type ArticleCardData = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  publishedAt: Date | null;
  category: { slug: string; name: string } | null;
  authorName: string;
};

const cardSelect = {
  id: true,
  slug: true,
  publishedAt: true,
  category: { select: { slug: true, name: true } },
  author: { select: { name: true } },
  publishedRevision: { select: { title: true, summary: true } },
} as const;

type CardRow = {
  id: string;
  slug: string;
  publishedAt: Date | null;
  category: { slug: string; name: string } | null;
  author: { name: string };
  publishedRevision: { title: string; summary: string } | null;
};

export function toCard(row: CardRow): ArticleCardData | null {
  if (!row.publishedRevision) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.publishedRevision.title,
    summary: row.publishedRevision.summary,
    publishedAt: row.publishedAt,
    category: row.category,
    authorName: row.author.name,
  };
}

export const getLatestArticles = unstable_cache(
  async (limit: number): Promise<ArticleCardData[]> => {
    const rows = await db.article.findMany({
      where: { status: "PUBLISHED", publishedRevisionId: { not: null } },
      orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }],
      take: limit,
      select: cardSelect,
    });
    return rows.map(toCard).filter((c): c is ArticleCardData => c !== null);
  },
  ["latest-articles"],
  { tags: [TAGS.articles], revalidate: 3600 },
);

export const getArticlesByIds = unstable_cache(
  async (ids: string[]): Promise<ArticleCardData[]> => {
    if (ids.length === 0) return [];
    const rows = await db.article.findMany({
      where: { id: { in: ids }, status: "PUBLISHED" },
      select: cardSelect,
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    return ids
      .map((id) => byId.get(id))
      .filter((r): r is NonNullable<typeof r> => !!r)
      .map(toCard)
      .filter((c): c is ArticleCardData => c !== null);
  },
  ["articles-by-ids"],
  { tags: [TAGS.articles], revalidate: 3600 },
);

export const getFaqTeaser = unstable_cache(
  async (limit: number) =>
    db.faqItem.findMany({
      where: { published: true },
      orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }],
      take: limit,
      select: { id: true, question: true, answerText: true },
    }),
  ["faq-teaser"],
  { tags: [TAGS.faq], revalidate: 3600 },
);
