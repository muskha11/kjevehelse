import "server-only";

import { HL_START, HL_STOP } from "@/lib/highlight";

import { db } from "../db";

/**
 * SearchService: Postgres full-text search over published articles, topic/static pages and
 * FAQ, with the `norwegian_unaccent` configuration (stemming + accent folding). Articles use
 * the stored, weighted vector; pages and FAQ are small and are vectorised on the fly.
 * Swap this module for Meilisearch etc. without touching the pages.
 */

export type SearchHit = {
  type: "article" | "topic" | "page" | "faq";
  href: string;
  title: string;
  /** Contains HL_START/HL_STOP markers around matches; never HTML. */
  snippet: string;
  rank: number;
};

const HEADLINE = `StartSel=${HL_START}, StopSel=${HL_STOP}, MaxWords=35, MinWords=15, MaxFragments=2, FragmentDelimiter=" … "`;
const MAX_RESULTS = 50;

export async function search(q: string): Promise<SearchHit[]> {
  const query = q.trim().slice(0, 200);
  if (query.length < 2) return [];
  const rows = await db.$queryRaw<SearchHit[]>`
    WITH query AS (SELECT websearch_to_tsquery('norwegian_unaccent', ${query}) AS tsq)
    SELECT * FROM (
      SELECT 'article' AS type, '/artikler/' || a.slug AS href, r.title,
             ts_headline('norwegian_unaccent', coalesce(a."searchText", ''), query.tsq, ${HEADLINE}) AS snippet,
             ts_rank_cd(a."searchVector", query.tsq) * 1.2 AS rank
      FROM article a
      JOIN article_revision r ON r.id = a."publishedRevisionId"
      JOIN "user" u ON u.id = a."authorId", query
      WHERE a.status = 'PUBLISHED' AND u."deletedAt" IS NULL AND a."searchVector" @@ query.tsq
      UNION ALL
      SELECT CASE WHEN p.kind = 'TOPIC' THEN 'topic' ELSE 'page' END,
             CASE WHEN p.kind = 'TOPIC' THEN '/kunnskap/' || p.slug ELSE '/' || p.slug END,
             r.title,
             ts_headline('norwegian_unaccent', r."searchText", query.tsq, ${HEADLINE}),
             ts_rank_cd(
               setweight(to_tsvector('norwegian_unaccent', r.title), 'A') ||
               to_tsvector('norwegian_unaccent', r."searchText"), query.tsq)
               * CASE WHEN p.kind = 'TOPIC' THEN 1.5 ELSE 0.6 END
      FROM page p JOIN page_revision r ON r.id = p."publishedRevisionId", query
      WHERE p.status = 'PUBLISHED'
        AND (setweight(to_tsvector('norwegian_unaccent', r.title), 'A') ||
             to_tsvector('norwegian_unaccent', r."searchText")) @@ query.tsq
      UNION ALL
      SELECT 'faq', '/sporsmal-og-svar#sporsmal-' || f.id, f.question,
             ts_headline('norwegian_unaccent', f."answerText", query.tsq, ${HEADLINE}),
             ts_rank_cd(to_tsvector('norwegian_unaccent', f.question || ' ' || f."answerText"), query.tsq)
      FROM faq_item f, query
      WHERE f.published AND to_tsvector('norwegian_unaccent', f.question || ' ' || f."answerText") @@ query.tsq
    ) hits
    ORDER BY rank DESC
    LIMIT ${MAX_RESULTS}`;
  return rows.map((r) => ({ ...r, rank: Number(r.rank) }));
}

export type Suggestion = { title: string; href: string };

/** Typo-tolerant title suggestions (pg_trgm word similarity) for the search box. */
export async function suggest(q: string): Promise<Suggestion[]> {
  const query = q.trim().slice(0, 100);
  if (query.length < 2) return [];
  const like = `%${query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return db.$queryRaw<Suggestion[]>`
    SELECT title, href FROM (
      SELECT r.title, '/artikler/' || a.slug AS href, word_similarity(${query}, r.title) AS score
      FROM article a JOIN article_revision r ON r.id = a."publishedRevisionId"
      WHERE a.status = 'PUBLISHED'
      UNION ALL
      SELECT r.title, CASE WHEN p.kind = 'TOPIC' THEN '/kunnskap/' || p.slug ELSE '/' || p.slug END,
             word_similarity(${query}, r.title)
      FROM page p JOIN page_revision r ON r.id = p."publishedRevisionId"
      WHERE p.status = 'PUBLISHED'
    ) s
    WHERE score > 0.3 OR title ILIKE ${like}
    ORDER BY score DESC
    LIMIT 6`;
}
