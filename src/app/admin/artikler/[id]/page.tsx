import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";

import { ConfirmButton } from "@/components/admin/confirm-button";
import { PageHeader } from "@/components/app/app-shell";
import { SubmitButton } from "@/components/forms/submit-button";
import { CommentThread } from "@/components/review/comment-thread";
import { DiffView } from "@/components/review/diff-view";
import { ReviewActions } from "@/components/review/review-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card } from "@/components/ui/card";
import { dynamicRoute } from "@/lib/route";
import { deleteAnyArticleAction } from "@/server/actions/articles";
import { restoreRevisionAction, toggleFeaturedAction } from "@/server/actions/review";
import { requireStaff } from "@/server/auth/session";
import { can } from "@/server/policy";
import { getReviewData } from "@/server/queries/review";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.articles");
  return { title: t("title") };
}

export default async function ReviewArticlePage({ params }: PageProps<"/admin/artikler/[id]">) {
  const user = await requireStaff({ action: "article:review" });
  const { id } = await params;
  const [t, ts, tCheck, tc, format] = await Promise.all([
    getTranslations("admin.review"),
    getTranslations("articleStatus"),
    getTranslations("editor.checklist.items"),
    getTranslations(),
    getFormatter(),
  ]);
  const data = await getReviewData(id, {
    image: t("blocks.image"),
    gallery: t("blocks.gallery"),
    video: t("blocks.video"),
    embed: t("blocks.embed"),
    rule: t("blocks.rule"),
  });
  if (!data) notFound();

  const title = data.draft?.title || data.published?.title || tc("admin.articles.untitled");
  const canPublish = can(user, { action: "article:publish" });
  const underReview = ["SUBMITTED", "IN_REVIEW", "APPROVED"].includes(data.status);
  const dt = (d: Date) => format.dateTime(d, { dateStyle: "medium", timeStyle: "short" });
  const checkText = (c: { code: string; count?: number }) =>
    (tCheck as unknown as (k: string, v?: Record<string, number>) => string)(c.code, {
      count: c.count ?? 0,
    });

  return (
    <>
      <Link href="/admin/artikler" className="mb-4 inline-block text-sm">
        ← {t("back")}
      </Link>
      <PageHeader
        title={title}
        description={[
          t("by", { name: data.author.name }),
          data.category ? t("category", { name: data.category }) : t("noCategory"),
        ].join(" · ")}
        actions={<Badge variant={data.live ? "success" : "neutral"}>{ts(data.status)}</Badge>}
      />

      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="min-w-0 space-y-6">
          {data.live && data.draft && underReview && (
            <Callout variant="info" label={tc("content.callout.info")}>
              {t("liveNotice")}
            </Callout>
          )}
          {data.scheduledAt && (
            <Callout variant="info" label={tc("content.callout.info")}>
              {t("scheduledNotice", { date: dt(data.scheduledAt) })}
            </Callout>
          )}

          <div className="flex flex-wrap gap-3">
            <Link
              href={dynamicRoute(`/dashboard/artikler/${data.id}`)}
              className="inline-flex min-h-11 items-center rounded-lg border border-input px-4 font-semibold no-underline"
            >
              {t("edit")}
            </Link>
            {data.draft && (
              <Link
                href={dynamicRoute(`/dashboard/artikler/${data.id}/forhandsvis`)}
                className="inline-flex min-h-11 items-center rounded-lg border border-input px-4 font-semibold no-underline"
              >
                {t("openPreview")}
              </Link>
            )}
            {data.live && (
              <Link
                href={dynamicRoute(`/artikler/${data.slug}`)}
                className="inline-flex min-h-11 items-center rounded-lg border border-input px-4 font-semibold no-underline"
              >
                {t("openLive")}
              </Link>
            )}
          </div>

          {data.draft && (
            <Card>
              <h2 className="mb-3 text-lg">{t("checklist")}</h2>
              {data.checklist.length === 0 ? (
                <p className="flex items-center gap-2">
                  <CircleCheck aria-hidden="true" className="size-5 text-tip-foreground" />
                  {t("checklistOk")}
                </p>
              ) : (
                <ul className="space-y-2">
                  {data.checklist.map((c) => (
                    <li key={c.code} className="flex gap-2">
                      {c.level === "error" ? (
                        <CircleAlert
                          aria-label={tc("editor.checklist.error")}
                          className="size-5 shrink-0 text-danger-foreground"
                        />
                      ) : (
                        <TriangleAlert
                          aria-label={tc("editor.checklist.warning")}
                          className="size-5 shrink-0 text-warning-foreground"
                        />
                      )}
                      {checkText(c)}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          {data.diff && (
            <Card>
              <h2 className="mb-4 text-lg">{t("changes")}</h2>
              {[data.diff.title, data.diff.summary, data.diff.body, data.diff.references].every(
                (ops) => ops.every((o) => o.type === "same"),
              ) ? (
                <p className="text-muted-foreground">{t("changesNone")}</p>
              ) : (
                <div className="space-y-6">
                  <DiffView label={t("diffTitle")} ops={data.diff.title} />
                  <DiffView label={t("diffSummary")} ops={data.diff.summary} />
                  <DiffView label={t("diffBody")} ops={data.diff.body} />
                  <DiffView label={t("diffReferences")} ops={data.diff.references} />
                </div>
              )}
            </Card>
          )}

          <Card>
            <CommentThread articleId={data.id} />
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <h2 className="mb-4 text-lg">{t("decision")}</h2>
            <ReviewActions
              articleId={data.id}
              actions={
                canPublish
                  ? data.actions
                  : data.actions.filter(
                      (a) => !["publish", "schedule", "unpublish", "republish"].includes(a),
                    )
              }
              defaultSchedule={data.suggestedSchedule}
            />
            {canPublish && data.live && (
              <form action={toggleFeaturedAction} className="mt-4 border-t border-border pt-4">
                <input type="hidden" name="articleId" value={data.id} />
                <SubmitButton variant="outline" pendingLabel={tc("common.saving")}>
                  {data.featured ? t("unfeature") : t("feature")}
                </SubmitButton>
              </form>
            )}
            <form action={deleteAnyArticleAction} className="mt-4 border-t border-border pt-4">
              <input type="hidden" name="articleId" value={data.id} />
              <ConfirmButton variant="danger" confirm={t("deleteConfirm")}>
                {t("delete")}
              </ConfirmButton>
            </form>
          </Card>

          <Card>
            <h2 className="mb-1 text-lg">{t("history")}</h2>
            <p className="mb-4 text-sm text-muted-foreground">{t("restoreHint")}</p>
            <ol className="space-y-3">
              {data.revisions.map((r) => (
                <li key={r.id} className="rounded-lg border border-border p-3">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {t("version", { version: r.version })}
                    {r.role === "draft" && <Badge>{t("roleDraft")}</Badge>}
                    {r.role === "published" && (
                      <Badge variant="success">{t("rolePublished")}</Badge>
                    )}
                  </p>
                  <p className="text-sm">{r.title || tc("admin.articles.untitled")}</p>
                  <p className="text-sm text-muted-foreground">
                    {t("versionMeta", { name: r.createdBy, date: dt(r.createdAt) })}
                  </p>
                  {r.role !== "draft" && !underReview && (
                    <form action={restoreRevisionAction} className="mt-2">
                      <input type="hidden" name="articleId" value={data.id} />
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

          <Card>
            <h2 className="mb-4 text-lg">{t("timeline")}</h2>
            <ol className="space-y-2 text-sm">
              {data.events.map((e) => (
                <li key={e.id}>
                  <time
                    dateTime={e.createdAt.toISOString()}
                    className="block text-muted-foreground"
                  >
                    {dt(e.createdAt)}
                  </time>
                  {t("eventLine", {
                    actor: e.actor ?? t("system"),
                    from: e.from ? ts(e.from) : "–",
                    to: ts(e.to),
                  })}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
