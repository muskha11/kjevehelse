import "server-only";

import { unstable_cache } from "next/cache";

import type { Prisma } from "@/generated/prisma/client";
import { citationOrder, readingMinutes, wordCount, docToPlainText } from "@/lib/editor/analyze";
import type { DocNode } from "@/lib/editor/schema";
import type { ProfessionValue } from "@/lib/professions";

import { TAGS } from "../cache-tags";
import { db } from "../db";
import { readDoc } from "./doc";
import { numberReferences } from "@/lib/references";

/** Card data. Dates are ISO strings because unstable_cache serialises results as JSON. */
export type ArticleCardData = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  publishedAt: string | null;
  category: { slug: string; name: string } | null;
  authorName: string;
};

export const cardSelect = {
  id: true,
  slug: true,
  publishedAt: true,
  category: { select: { slug: true, name: true } },
  author: { select: { name: true } },
  publishedRevision: { select: { title: true, summary: true } },
} as const satisfies Prisma.ArticleSelect;

type CardRow = Prisma.ArticleGetPayload<{ select: typeof cardSelect }>;

export function toCard(row: CardRow): ArticleCardData | null {
  if (!row.publishedRevision) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.publishedRevision.title,
    summary: row.publishedRevision.summary,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    category: row.category,
    authorName: row.author.name,
  };
}

function cards(rows: CardRow[]): ArticleCardData[] {
  return rows.map(toCard).filter((c): c is ArticleCardData => c !== null);
}

/** Only published, non-deleted-author articles are ever public. */
/**
 * Live = has a published revision and is not archived. The status may be SUBMITTED/IN_REVIEW etc.
 * while a newer revision of an already published article is reviewed (docs/DECISIONS.md D17).
 */
export const publicArticleWhere = {
  status: { not: "ARCHIVED" },
  publishedRevisionId: { not: null },
  author: { deletedAt: null },
} as const satisfies Prisma.ArticleWhereInput;

export const ARTICLE_SORTS = ["newest", "popular", "updated"] as const;
export type ArticleSort = (typeof ARTICLE_SORTS)[number];
export const ARTICLES_PAGE_SIZE = 12;

const ORDER: Record<ArticleSort, Prisma.ArticleOrderByWithRelationInput[]> = {
  newest: [{ pinned: "desc" }, { publishedAt: "desc" }],
  popular: [{ viewCount: "desc" }, { publishedAt: "desc" }],
  updated: [{ medicallyReviewedAt: { sort: "desc", nulls: "last" } }, { publishedAt: "desc" }],
};

/** Ids of published articles matching a free-text query, best match first. */
async function matchingArticleIds(q: string): Promise<string[]> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM article
    WHERE status = 'PUBLISHED' AND "searchVector" @@ websearch_to_tsquery('norwegian_unaccent', ${q})
    ORDER BY ts_rank_cd("searchVector", websearch_to_tsquery('norwegian_unaccent', ${q})) DESC
    LIMIT 500`;
  return rows.map((r) => r.id);
}

export type ArticleListParams = {
  q?: string;
  category?: string;
  tag?: string;
  sort: ArticleSort;
  page: number;
};

export async function listArticles(params: ArticleListParams) {
  const ids = params.q ? await matchingArticleIds(params.q) : null;
  const where: Prisma.ArticleWhereInput = {
    ...publicArticleWhere,
    ...(params.category && { category: { slug: params.category } }),
    ...(params.tag && { tags: { some: { tag: { slug: params.tag } } } }),
    ...(ids && { id: { in: ids } }),
  };
  const [total, rows] = await Promise.all([
    db.article.count({ where }),
    db.article.findMany({
      where,
      orderBy: ORDER[params.sort],
      skip: (params.page - 1) * ARTICLES_PAGE_SIZE,
      take: ARTICLES_PAGE_SIZE,
      select: cardSelect,
    }),
  ]);
  return { total, totalPages: Math.ceil(total / ARTICLES_PAGE_SIZE), items: cards(rows) };
}

export const getLatestArticles = unstable_cache(
  async (limit: number) =>
    cards(
      await db.article.findMany({
        where: publicArticleWhere,
        orderBy: ORDER.newest,
        take: limit,
        select: cardSelect,
      }),
    ),
  ["latest-articles"],
  { tags: [TAGS.articles], revalidate: 3600 },
);

export const getArticlesByIds = unstable_cache(
  async (ids: string[]) => {
    if (ids.length === 0) return [];
    const rows = await db.article.findMany({
      where: { ...publicArticleWhere, id: { in: ids } },
      select: cardSelect,
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    return cards(ids.map((id) => byId.get(id)).filter((r): r is CardRow => !!r));
  },
  ["articles-by-ids"],
  { tags: [TAGS.articles], revalidate: 3600 },
);

export const getCategories = unstable_cache(
  async () =>
    db.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        slug: true,
        name: true,
        description: true,
        seoTitle: true,
        seoDescription: true,
        _count: { select: { articles: { where: publicArticleWhere } } },
      },
    }),
  ["categories"],
  { tags: [TAGS.taxonomy, TAGS.articles], revalidate: 3600 },
);

export const getTag = unstable_cache(
  async (slug: string) =>
    db.tag.findUnique({
      where: { slug },
      select: { slug: true, name: true, description: true, seoTitle: true, seoDescription: true },
    }),
  ["tag"],
  { tags: [TAGS.taxonomy], revalidate: 3600 },
);

export type ArticleDetail = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  content: DocNode;
  disclosure: string | null;
  readingMinutes: number;
  publishedAt: string | null;
  medicallyReviewedAt: string | null;
  updatedAt: string;
  reviewerName: string | null;
  category: { slug: string; name: string } | null;
  tags: { slug: string; name: string }[];
  author: {
    name: string;
    profile: {
      slug: string;
      profession: ProfessionValue;
      title: string | null;
      workplace: string | null;
    } | null;
  };
  /** References in citation order (cited first), then uncited ones. */
  references: {
    key: string;
    number: number;
    authors: string;
    title: string;
    journal: string | null;
    year: number | null;
    volume: string | null;
    issue: string | null;
    pages: string | null;
    doi: string | null;
    pmid: string | null;
    url: string | null;
  }[];
};

export function getArticleBySlug(slug: string) {
  return unstable_cache(
    async (): Promise<ArticleDetail | null> => {
      const a = await db.article.findFirst({
        where: { ...publicArticleWhere, slug },
        select: {
          id: true,
          slug: true,
          publishedAt: true,
          medicallyReviewedAt: true,
          updatedAt: true,
          reviewedBy: { select: { name: true } },
          category: { select: { slug: true, name: true } },
          tags: { select: { tag: { select: { slug: true, name: true } } } },
          author: {
            select: {
              name: true,
              status: true,
              profile: {
                select: {
                  slug: true,
                  profession: true,
                  title: true,
                  workplace: true,
                  visible: true,
                },
              },
            },
          },
          publishedRevision: {
            select: {
              title: true,
              summary: true,
              content: true,
              disclosure: true,
              references: true,
            },
          },
        },
      });
      const rev = a?.publishedRevision;
      if (!a || !rev) return null;
      const content = readDoc(rev.content, `article:${a.id}`);
      const references = numberReferences(citationOrder(content), rev.references);
      const showProfile = a.author.status === "APPROVED" && a.author.profile?.visible;
      return {
        id: a.id,
        slug: a.slug,
        title: rev.title,
        summary: rev.summary,
        content,
        disclosure: rev.disclosure,
        readingMinutes: readingMinutes(wordCount(docToPlainText(content))),
        publishedAt: a.publishedAt?.toISOString() ?? null,
        medicallyReviewedAt: a.medicallyReviewedAt?.toISOString() ?? null,
        // Draft autosaves touch article.updatedAt; the public date follows the live revision.
        updatedAt: (a.medicallyReviewedAt ?? a.publishedAt ?? a.updatedAt).toISOString(),
        reviewerName: a.reviewedBy?.name ?? null,
        category: a.category,
        tags: a.tags.map((t) => t.tag),
        author: {
          name: a.author.name,
          profile:
            showProfile && a.author.profile
              ? {
                  slug: a.author.profile.slug,
                  profession: a.author.profile.profession,
                  title: a.author.profile.title,
                  workplace: a.author.profile.workplace,
                }
              : null,
        },
        references: references.map(({ id: _id, revisionId: _rev, ...r }) => r),
      };
    },
    ["article", slug],
    { tags: [TAGS.articles], revalidate: 3600 },
  )();
}

/** Same category or shared tags first, then latest. */
export async function getRelatedArticles(article: ArticleDetail, limit = 3) {
  const rows = await db.article.findMany({
    where: {
      ...publicArticleWhere,
      id: { not: article.id },
      // An empty OR matches nothing, which is what we want when there is nothing to relate on.
      OR: [
        ...(article.category ? [{ category: { slug: article.category.slug } }] : []),
        ...(article.tags.length
          ? [{ tags: { some: { tag: { slug: { in: article.tags.map((t) => t.slug) } } } } }]
          : []),
      ],
    },
    orderBy: ORDER.newest,
    take: limit,
    select: cardSelect,
  });
  return cards(rows);
}
