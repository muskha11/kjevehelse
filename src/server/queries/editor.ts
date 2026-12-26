import "server-only";

import { emptyDoc, type DocNode } from "@/lib/editor/schema";
import { referencedMediaIds } from "@/lib/editor/analyze";
import type { ReferenceInput } from "@/lib/validation/reference";

import { isStaff, type SessionUser } from "../auth/session";
import { db } from "../db";
import { can } from "../policy";
import { readDoc } from "./doc";
import { getMediaForOwner, type MediaItem } from "./media";

export type EditorData = {
  articleId: string;
  status: string;
  slug: string;
  isPublished: boolean;
  /** null when there is no editable draft (submitted, or published without a new draft). */
  draft: {
    revisionId: string;
    version: number;
    updatedAt: string;
    title: string;
    summary: string;
    content: DocNode;
    references: ReferenceInput[];
    disclosure: string;
    rightsConfirmed: boolean;
    consentConfirmed: boolean;
  } | null;
  lockedTitle: string;
  categoryId: string | null;
  tagIds: string[];
  canSubmit: boolean;
  /** Administrators can publish without a separate review. */
  canPublish: boolean;
  /** No draft is open, but this user may start one from the submitted or published version. */
  canStartRevision: boolean;
  media: MediaItem[];
};

const opt = (v: string | null) => v ?? undefined;

export async function getEditorData(
  user: SessionUser,
  articleId: string,
): Promise<EditorData | null> {
  const article = await db.article.findUnique({
    where: { id: articleId },
    include: {
      draftRevision: { include: { references: { orderBy: { key: "asc" } } } },
      publishedRevision: { select: { title: true } },
      tags: { select: { tagId: true } },
    },
  });
  if (!article || !can(user, { action: "article:read", resource: article })) return null;

  const rev = article.draftRevision;
  const editable =
    rev && !rev.lockedAt && can(user, { action: "article:update", resource: article });
  const content = editable ? readDoc(rev.content, `revision ${rev.id}`, false) : emptyDoc;
  const media = editable
    ? (await Promise.all(referencedMediaIds(content).map((id) => getMediaForOwner(id)))).filter(
        (m): m is MediaItem => m !== null,
      )
    : [];

  return {
    articleId: article.id,
    status: article.status,
    slug: article.slug,
    isPublished: article.publishedRevisionId !== null,
    draft: editable
      ? {
          revisionId: rev.id,
          version: rev.version,
          updatedAt: rev.updatedAt.toISOString(),
          title: rev.title,
          summary: rev.summary,
          content,
          references: rev.references.map((r) => ({
            key: r.key,
            authors: r.authors,
            title: r.title,
            journal: opt(r.journal),
            year: r.year ?? undefined,
            volume: opt(r.volume),
            issue: opt(r.issue),
            pages: opt(r.pages),
            doi: opt(r.doi),
            pmid: opt(r.pmid),
            url: opt(r.url),
          })),
          disclosure: rev.disclosure ?? "",
          rightsConfirmed: rev.rightsConfirmed,
          consentConfirmed: rev.consentConfirmed,
        }
      : null,
    lockedTitle: rev?.title || article.publishedRevision?.title || "",
    categoryId: article.categoryId,
    tagIds: article.tags.map((t) => t.tagId),
    canSubmit: Boolean(rev) && can(user, { action: "article:submit", resource: article }),
    canPublish: can(user, { action: "article:publishDirect" }),
    canStartRevision:
      !editable &&
      (article.status === "PUBLISHED" || isStaff(user)) &&
      can(user, { action: "article:update", resource: article }),
    media,
  };
}

export type OwnArticle = {
  id: string;
  title: string;
  status: string;
  updatedAt: string;
  isPublished: boolean;
  slug: string;
  hasDraft: boolean;
};

export async function listOwnArticles(userId: string): Promise<OwnArticle[]> {
  const rows = await db.article.findMany({
    where: { authorId: userId },
    orderBy: { updatedAt: "desc" },
    include: {
      draftRevision: { select: { title: true, updatedAt: true, lockedAt: true } },
      publishedRevision: { select: { title: true } },
    },
    take: 200,
  });
  return rows.map((a) => ({
    id: a.id,
    title: a.draftRevision?.title || a.publishedRevision?.title || "",
    status: a.status,
    updatedAt: (a.draftRevision?.updatedAt ?? a.updatedAt).toISOString(),
    isPublished: a.publishedRevisionId !== null,
    slug: a.slug,
    hasDraft: Boolean(a.draftRevision && !a.draftRevision.lockedAt),
  }));
}

export async function getTaxonomy() {
  const [categories, tags] = await Promise.all([
    db.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.tag.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return { categories, tags };
}
