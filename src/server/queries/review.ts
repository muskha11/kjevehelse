import "server-only";

import type { ArticleStatus, Prisma } from "@/generated/prisma/client";
import { type BlockLabels, docToBlocks } from "@/lib/editor/analyze";
import { type ChecklistItem, submissionChecklist } from "@/lib/editor/checklist";
import { parseDoc } from "@/lib/editor/schema";
import { diffBlocks, type DiffOp } from "@/lib/diff";
import { dateToOsloLocal } from "@/lib/oslo-time";
import { availableActions, type ReviewAction } from "@/lib/workflow";

import { workflowState } from "../articles/review";
import { db } from "../db";

/** Admin article list filters. "review" = everything waiting for a decision. */
export const ARTICLE_FILTERS = [
  "review",
  "APPROVED",
  "PUBLISHED",
  "CHANGES_REQUESTED",
  "DRAFT",
  "REJECTED",
  "ARCHIVED",
  "all",
] as const;
export type ArticleFilter = (typeof ARTICLE_FILTERS)[number];

export function articleFilterWhere(filter: ArticleFilter, q: string): Prisma.ArticleWhereInput {
  const status: Prisma.ArticleWhereInput =
    filter === "review"
      ? { status: { in: ["SUBMITTED", "IN_REVIEW"] } }
      : filter === "all"
        ? {}
        : { status: filter };
  const search: Prisma.ArticleWhereInput = q
    ? {
        OR: [
          { draftRevision: { title: { contains: q, mode: "insensitive" } } },
          { publishedRevision: { title: { contains: q, mode: "insensitive" } } },
          { author: { name: { contains: q, mode: "insensitive" } } },
        ],
      }
    : {};
  return { AND: [status, search] };
}

export const ADMIN_ARTICLES_PAGE_SIZE = 25;

export async function listAdminArticles(filter: ArticleFilter, q: string, page: number) {
  const where = articleFilterWhere(filter, q);
  const [total, rows, counts] = await Promise.all([
    db.article.count({ where }),
    db.article.findMany({
      where,
      orderBy: filter === "review" ? { updatedAt: "asc" } : { updatedAt: "desc" },
      skip: (page - 1) * ADMIN_ARTICLES_PAGE_SIZE,
      take: ADMIN_ARTICLES_PAGE_SIZE,
      select: articleRowSelect,
    }),
    db.article.groupBy({ by: ["status"], _count: true }),
  ]);
  const byStatus = Object.fromEntries(counts.map((c) => [c.status, c._count])) as Partial<
    Record<ArticleStatus, number>
  >;
  return { total, rows: rows.map(toRow), byStatus };
}

export const articleRowSelect = {
  id: true,
  slug: true,
  status: true,
  featured: true,
  updatedAt: true,
  publishedAt: true,
  scheduledAt: true,
  publishedRevisionId: true,
  author: { select: { name: true } },
  category: { select: { name: true } },
  draftRevision: { select: { title: true } },
  publishedRevision: { select: { title: true } },
} satisfies Prisma.ArticleSelect;

export type AdminArticleRow = ReturnType<typeof toRow>;
function toRow(a: Prisma.ArticleGetPayload<{ select: typeof articleRowSelect }>) {
  return {
    id: a.id,
    slug: a.slug,
    status: a.status,
    featured: a.featured,
    live: a.publishedRevisionId !== null && a.status !== "ARCHIVED",
    title: a.draftRevision?.title || a.publishedRevision?.title || "",
    author: a.author.name,
    category: a.category?.name ?? null,
    updatedAt: a.updatedAt,
    publishedAt: a.publishedAt,
    scheduledAt: a.scheduledAt,
  };
}

export type ReviewData = {
  id: string;
  slug: string;
  status: ArticleStatus;
  live: boolean;
  featured: boolean;
  scheduledAt: Date | null;
  publishedAt: Date | null;
  updatedAt: Date;
  author: { id: string; name: string; email: string };
  category: string | null;
  draft: { id: string; version: number; title: string; summary: string; locked: boolean } | null;
  published: { title: string } | null;
  actions: ReviewAction[];
  /** Default for the schedule field: tomorrow 08:00 Norwegian time. */
  suggestedSchedule: string;
  checklist: ChecklistItem[];
  /** Changes from the live revision to the draft (null when there is nothing to compare). */
  diff: { title: DiffOp[]; summary: DiffOp[]; body: DiffOp[]; references: DiffOp[] } | null;
  revisions: {
    id: string;
    version: number;
    title: string;
    createdAt: Date;
    createdBy: string;
    role: "draft" | "published" | null;
  }[];
  events: {
    id: string;
    from: ArticleStatus | null;
    to: ArticleStatus;
    actor: string | null;
    createdAt: Date;
    message: string | null;
  }[];
};

const revisionSelect = {
  id: true,
  version: true,
  title: true,
  summary: true,
  content: true,
  disclosure: true,
  rightsConfirmed: true,
  consentConfirmed: true,
  lockedAt: true,
  references: { select: { key: true, authors: true, title: true, year: true } },
} satisfies Prisma.ArticleRevisionSelect;

export async function getReviewData(
  articleId: string,
  labels: BlockLabels,
): Promise<ReviewData | null> {
  const a = await db.article.findUnique({
    where: { id: articleId },
    include: {
      author: { select: { id: true, name: true, email: true } },
      category: { select: { name: true } },
      draftRevision: { select: revisionSelect },
      publishedRevision: { select: revisionSelect },
      revisions: {
        orderBy: { version: "desc" },
        take: 50,
        select: {
          id: true,
          version: true,
          title: true,
          createdAt: true,
          createdBy: { select: { name: true } },
        },
      },
      events: {
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          from: true,
          to: true,
          createdAt: true,
          message: true,
          actor: { select: { name: true } },
        },
      },
    },
  });
  if (!a) return null;
  const draft = a.draftRevision;
  const pub = a.publishedRevision;
  const draftDoc = draft ? parseDoc(draft.content) : null;

  const refLine = (r: { authors: string; title: string; year: number | null }) =>
    `${r.authors}. ${r.title}${r.year ? ` (${r.year})` : ""}`;
  const diff =
    draft && pub && draftDoc
      ? {
          title: diffBlocks([pub.title], [draft.title]),
          summary: diffBlocks([pub.summary], [draft.summary]),
          body: diffBlocks(
            docToBlocks(parseDoc(pub.content), labels),
            docToBlocks(draftDoc, labels),
          ),
          references: diffBlocks(pub.references.map(refLine), draft.references.map(refLine)),
        }
      : null;

  return {
    id: a.id,
    slug: a.slug,
    status: a.status,
    live: a.publishedRevisionId !== null && a.status !== "ARCHIVED",
    featured: a.featured,
    scheduledAt: a.scheduledAt,
    publishedAt: a.publishedAt,
    updatedAt: a.updatedAt,
    author: a.author,
    category: a.category?.name ?? null,
    draft: draft
      ? {
          id: draft.id,
          version: draft.version,
          title: draft.title,
          summary: draft.summary,
          locked: Boolean(draft.lockedAt),
        }
      : null,
    published: pub ? { title: pub.title } : null,
    actions: availableActions(workflowState(a)),
    suggestedSchedule: `${dateToOsloLocal(new Date(Date.now() + 86_400_000)).slice(0, 10)}T08:00`,
    checklist:
      draft && draftDoc
        ? submissionChecklist({
            title: draft.title,
            summary: draft.summary,
            categoryId: a.categoryId,
            content: draftDoc,
            referenceKeys: draft.references.map((r) => r.key),
            disclosure: draft.disclosure ?? "",
            rightsConfirmed: draft.rightsConfirmed,
            consentConfirmed: draft.consentConfirmed,
          })
        : [],
    diff,
    revisions: a.revisions.map((r) => ({
      id: r.id,
      version: r.version,
      title: r.title,
      createdAt: r.createdAt,
      createdBy: r.createdBy.name,
      role:
        r.id === a.draftRevisionId ? "draft" : r.id === a.publishedRevisionId ? "published" : null,
    })),
    events: a.events.map((e) => ({
      id: e.id,
      from: e.from,
      to: e.to,
      actor: e.actor?.name ?? null,
      createdAt: e.createdAt,
      message: e.message,
    })),
  };
}

export async function getReviewComments(articleId: string) {
  return db.articleComment.findMany({
    where: { articleId },
    orderBy: { createdAt: "asc" },
    take: 200,
    select: {
      id: true,
      body: true,
      createdAt: true,
      author: { select: { id: true, name: true, role: true } },
      revisionId: true,
    },
  });
}
