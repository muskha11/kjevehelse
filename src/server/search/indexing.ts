import type { PrismaClient } from "@/generated/prisma/client";
import { docToPlainText } from "@/lib/editor/analyze";
import type { DocNode } from "@/lib/editor/schema";

/**
 * Full-text index maintenance. No `server-only` guard: the seed and the worker use it too.
 * Text search configuration `norwegian_unaccent` is created in the init migration.
 */

type Db = Pick<PrismaClient, "$executeRaw">;

export function searchableText(title: string, summary: string, content: DocNode): string {
  return [title, summary, docToPlainText(content)].filter(Boolean).join("\n");
}

/** Rebuilds an article's weighted search vector from its published revision. */
export async function indexArticle(
  db: Db,
  articleId: string,
  revision: { title: string; summary: string; content: DocNode },
): Promise<void> {
  const body = docToPlainText(revision.content);
  const text = searchableText(revision.title, revision.summary, revision.content);
  await db.$executeRaw`
    UPDATE article SET
      "searchText" = ${text},
      "searchVector" =
        setweight(to_tsvector('norwegian_unaccent', ${revision.title}), 'A') ||
        setweight(to_tsvector('norwegian_unaccent', ${revision.summary}), 'B') ||
        setweight(to_tsvector('norwegian_unaccent', ${body}), 'C')
    WHERE id = ${articleId}`;
}

/** Removes an article from search (unpublish/archive). */
export async function unindexArticle(db: Db, articleId: string): Promise<void> {
  await db.$executeRaw`UPDATE article SET "searchText" = NULL, "searchVector" = NULL WHERE id = ${articleId}`;
}
