import "server-only";

import { randomUUID } from "node:crypto";

import { revalidateTag } from "next/cache";

import type { Prisma } from "@/generated/prisma/client";
import { mediaReferences } from "@/lib/editor/analyze";
import { type DocNode, emptyDoc, parseDoc } from "@/lib/editor/schema";
import { type PageInput, RESERVED_SLUGS } from "@/lib/validation/content";

import { NotFoundError } from "../api";
import { audit } from "../audit";
import type { SessionUser } from "../auth/session";
import { TAGS } from "../cache-tags";
import { db } from "../db";
import { authorize } from "../policy";
import { searchableText } from "../search/indexing";
import { recordMove } from "./redirect-move";

export class PageInputError extends Error {
  constructor(
    readonly field: string,
    readonly key: string,
  ) {
    super(key);
  }
}

export const pagePath = (kind: "TOPIC" | "STATIC", slug: string) =>
  kind === "TOPIC" ? `/kunnskap/${slug}` : `/${slug}`;

function revalidatePage(...slugs: string[]) {
  revalidateTag(TAGS.pages, { expire: 0 });
  for (const s of slugs) revalidateTag(TAGS.page(s), { expire: 0 });
}

export async function createPage(user: SessionUser, kind: "TOPIC" | "STATIC"): Promise<string> {
  authorize(user, { action: "content:manage" });
  const last = await db.page.aggregate({ where: { kind }, _max: { sortOrder: true } });
  return db.$transaction(async (tx) => {
    const page = await tx.page.create({
      data: {
        slug: `ny-side-${randomUUID().slice(0, 8)}`,
        kind,
        sortOrder: (last._max.sortOrder ?? -1) + 1,
      },
    });
    await tx.pageRevision.create({
      data: {
        pageId: page.id,
        version: 1,
        title: "",
        summary: "",
        content: emptyDoc,
        createdById: user.id,
      },
    });
    await audit(
      {
        actor: user,
        action: "page.create",
        targetType: "Page",
        targetId: page.id,
        after: { kind },
      },
      tx,
    );
    return page.id;
  });
}

async function validateMedia(doc: DocNode) {
  const refs = mediaReferences(doc);
  if (refs.length === 0) return [];
  const rows = await db.media.findMany({
    where: { id: { in: refs.map((r) => r.id) } },
    select: { id: true, kind: true, status: true },
  });
  for (const r of refs) {
    const m = rows.find((row) => row.id === r.id);
    if (!m || m.kind !== r.kind || m.status === "FAILED" || m.status === "QUARANTINED") {
      throw new PageInputError("content", "admin.content.errors.media");
    }
  }
  return [...new Set(refs.map((r) => r.id))];
}

/**
 * Saves the page as a new revision (when its text changed) and optionally publishes it.
 * A published page stays live on its published revision until a newer one is published.
 */
export async function savePage(
  user: SessionUser,
  input: PageInput,
): Promise<{ published: boolean }> {
  authorize(user, { action: "content:manage" });
  const page = await db.page.findUnique({
    where: { id: input.pageId },
    include: { revisions: { orderBy: { version: "desc" }, take: 1 } },
  });
  if (!page) throw new NotFoundError();
  if (page.kind === "STATIC" && (RESERVED_SLUGS as readonly string[]).includes(input.slug)) {
    throw new PageInputError("slug", "admin.content.errors.slugReserved");
  }
  const clash = await db.page.findUnique({ where: { slug: input.slug }, select: { id: true } });
  if (clash && clash.id !== page.id)
    throw new PageInputError("slug", "admin.content.errors.slugTaken");

  let content: DocNode;
  try {
    content = parseDoc(JSON.parse(input.content));
  } catch {
    throw new PageInputError("content", "admin.content.errors.content");
  }
  const mediaIds = await validateMedia(content);
  const latest = page.revisions[0];
  const seoTitle = input.seoTitle || null;
  const seoDescription = input.seoDescription || null;
  const changed =
    !latest ||
    latest.title !== input.title ||
    latest.summary !== input.summary ||
    latest.seoTitle !== seoTitle ||
    latest.seoDescription !== seoDescription ||
    JSON.stringify(latest.content) !== JSON.stringify(content);
  const publish = input.intent === "publish";
  const oldPath = pagePath(page.kind, page.slug);
  const newPath = pagePath(page.kind, input.slug);
  const wasLive = page.status === "PUBLISHED" && page.publishedRevisionId !== null;

  await db.$transaction(async (tx) => {
    let revisionId = latest?.id;
    if (changed) {
      const rev = await tx.pageRevision.create({
        data: {
          pageId: page.id,
          version: (latest?.version ?? 0) + 1,
          title: input.title,
          summary: input.summary,
          content: content as unknown as Prisma.InputJsonValue,
          searchText: searchableText(input.title, input.summary, content),
          seoTitle,
          seoDescription,
          createdById: user.id,
          mediaUsages: { createMany: { data: mediaIds.map((mediaId) => ({ mediaId })) } },
        },
      });
      revisionId = rev.id;
    }
    await tx.page.update({
      where: { id: page.id },
      data: {
        slug: input.slug,
        icon: page.kind === "TOPIC" ? input.icon || null : null,
        sortOrder: input.sortOrder,
        ...(publish && {
          status: "PUBLISHED",
          publishedRevisionId: revisionId,
          ...(input.medicalReview && {
            medicallyReviewedAt: new Date(),
            reviewedByName: user.name,
          }),
        }),
      },
    });
    // Moving a live page keeps old links working.
    if (wasLive) await recordMove(tx, oldPath, newPath);
    await audit(
      {
        actor: user,
        action: publish ? "page.publish" : "page.save",
        targetType: "Page",
        targetId: page.id,
        after: {
          slug: input.slug,
          newRevision: changed,
          medicalReview: publish && input.medicalReview,
        },
      },
      tx,
    );
  });
  if (oldPath !== newPath) revalidateTag(TAGS.redirects, { expire: 0 });
  if (publish || wasLive) revalidatePage(page.slug, input.slug);
  return { published: publish };
}

export async function unpublishPage(user: SessionUser, pageId: string) {
  authorize(user, { action: "content:manage" });
  const page = await db.page.update({
    where: { id: pageId },
    data: { status: "DRAFT", publishedRevisionId: null },
  });
  await audit({ actor: user, action: "page.unpublish", targetType: "Page", targetId: pageId });
  revalidatePage(page.slug);
}

/** Copies an old revision to a new latest revision (not published). */
export async function restorePageRevision(
  user: SessionUser,
  pageId: string,
  revisionId: string,
): Promise<number> {
  authorize(user, { action: "content:manage" });
  const [source, last] = await Promise.all([
    db.pageRevision.findFirst({
      where: { id: revisionId, pageId },
      include: { mediaUsages: true },
    }),
    db.pageRevision.aggregate({ where: { pageId }, _max: { version: true } }),
  ]);
  if (!source) throw new NotFoundError();
  const version = (last._max.version ?? 0) + 1;
  await db.pageRevision.create({
    data: {
      pageId,
      version,
      title: source.title,
      summary: source.summary,
      content: source.content as Prisma.InputJsonValue,
      searchText: source.searchText,
      seoTitle: source.seoTitle,
      seoDescription: source.seoDescription,
      createdById: user.id,
      mediaUsages: {
        createMany: { data: source.mediaUsages.map((u) => ({ mediaId: u.mediaId })) },
      },
    },
  });
  await audit({
    actor: user,
    action: "page.restoreRevision",
    targetType: "Page",
    targetId: pageId,
    after: { from: source.version },
  });
  return version;
}

/** Only pages that are not live can be deleted. */
export async function deletePage(user: SessionUser, pageId: string) {
  authorize(user, { action: "content:manage" });
  const page = await db.page.findUnique({ where: { id: pageId } });
  if (!page) throw new NotFoundError();
  if (page.publishedRevisionId)
    throw new PageInputError("_form", "admin.content.errors.deleteLive");
  await db.page.delete({ where: { id: pageId } });
  await audit({
    actor: user,
    action: "page.delete",
    targetType: "Page",
    targetId: pageId,
    before: { slug: page.slug, kind: page.kind },
  });
}
