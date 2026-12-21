import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { ConfirmButton } from "@/components/admin/confirm-button";
import { PageForm } from "@/components/admin/page-form";
import { PageHeader } from "@/components/app/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { referencedMediaIds } from "@/lib/editor/analyze";
import { emptyDoc, parseDoc } from "@/lib/editor/schema";
import { dynamicRoute } from "@/lib/route";
import { param } from "@/lib/search-params";
import {
  deletePageAction,
  restorePageRevisionAction,
  unpublishPageAction,
} from "@/server/actions/admin-content";
import { requireStaff } from "@/server/auth/session";
import { pagePath } from "@/server/content/pages";
import { db } from "@/server/db";
import { getMediaForOwner, type MediaItem } from "@/server/queries/media";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.content");
  return { title: t("editTitle") };
}

export default async function EditPagePage({
  params,
  searchParams,
}: PageProps<"/admin/sider/[id]">) {
  await requireStaff({ action: "content:manage" });
  const { id } = await params;
  const restored = param((await searchParams).gjenopprettet, 6);
  const page = await db.page.findUnique({
    where: { id },
    include: {
      revisions: {
        orderBy: { version: "desc" },
        take: 30,
        include: { createdBy: { select: { name: true } } },
      },
    },
  });
  if (!page) notFound();
  const [t, format] = await Promise.all([getTranslations("admin.content"), getFormatter()]);
  const latest = page.revisions[0];
  const content = latest ? parseDoc(latest.content) : emptyDoc;
  const media = (await Promise.all(referencedMediaIds(content).map(getMediaForOwner))).filter(
    (m): m is MediaItem => m !== null,
  );
  const live = page.status === "PUBLISHED" && page.publishedRevisionId !== null;
  const path = pagePath(page.kind, page.slug);
  const dt = (d: Date) => format.dateTime(d, { dateStyle: "medium", timeStyle: "short" });

  return (
    <>
      <Link
        href={dynamicRoute(`/admin/sider?type=${page.kind}`)}
        className="mb-4 inline-block text-sm"
      >
        ← {t("back")}
      </Link>
      <PageHeader title={latest?.title || t("untitled")} description={t(`kinds.${page.kind}`)} />
      {restored && (
        <p
          role="status"
          className="mb-6 rounded-lg border border-tip-border bg-tip p-4 text-tip-foreground"
        >
          {t("restored", { version: restored })}
        </p>
      )}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <PageForm
          // Saving keeps the form (and its status message); a restore remounts it.
          key={restored || "form"}
          media={media}
          initial={{
            pageId: page.id,
            kind: page.kind,
            title: latest?.title ?? "",
            summary: latest?.summary ?? "",
            slug: page.slug,
            seoTitle: latest?.seoTitle ?? "",
            seoDescription: latest?.seoDescription ?? "",
            icon: page.icon ?? "",
            sortOrder: String(page.sortOrder),
            content,
          }}
        />
        <aside className="space-y-6">
          <Card className="space-y-3">
            <h2 className="text-lg">{t("statusPanel")}</h2>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant={live ? "success" : "neutral"}>{t(`pageStatus.${page.status}`)}</Badge>
              {live && latest && latest.id !== page.publishedRevisionId && (
                <Badge variant="info">{t("unpublishedChanges")}</Badge>
              )}
            </div>
            <p className="text-sm">
              {page.medicallyReviewedAt
                ? t("reviewedBy", {
                    date: format.dateTime(page.medicallyReviewedAt, { dateStyle: "medium" }),
                    name: page.reviewedByName ?? "–",
                  })
                : t("notReviewed")}
            </p>
            {live && (
              <>
                <Link href={dynamicRoute(path)} className="block font-semibold">
                  {t("viewLive")}
                </Link>
                <form action={unpublishPageAction}>
                  <input type="hidden" name="pageId" value={page.id} />
                  <ConfirmButton variant="outline" confirm={t("unpublishConfirm")}>
                    {t("unpublish")}
                  </ConfirmButton>
                </form>
              </>
            )}
            {!page.publishedRevisionId && (
              <form action={deletePageAction} className="border-t border-border pt-3">
                <input type="hidden" name="pageId" value={page.id} />
                <ConfirmButton variant="danger" confirm={t("deleteConfirm")}>
                  {t("delete")}
                </ConfirmButton>
              </form>
            )}
          </Card>
          <Card>
            <h2 className="mb-1 text-lg">{t("history")}</h2>
            <p className="mb-4 text-sm text-muted-foreground">{t("restoreHint")}</p>
            <ol className="space-y-3">
              {page.revisions.map((r, i) => (
                <li key={r.id} className="rounded-lg border border-border p-3">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {t("version", { version: r.version })}
                    {r.id === page.publishedRevisionId && (
                      <Badge variant="success">{t("livePill")}</Badge>
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t("versionMeta", { name: r.createdBy?.name ?? "–", date: dt(r.createdAt) })}
                  </p>
                  {i > 0 && (
                    <form action={restorePageRevisionAction} className="mt-2">
                      <input type="hidden" name="pageId" value={page.id} />
                      <input type="hidden" name="revisionId" value={r.id} />
                      <Button type="submit" variant="outline" size="sm">
                        {t("restore")}
                        <span className="sr-only"> ({t("version", { version: r.version })})</span>
                      </Button>
                    </form>
                  )}
                </li>
              ))}
            </ol>
          </Card>
        </aside>
      </div>
    </>
  );
}
