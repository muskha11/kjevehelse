import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { ArticleEditor } from "@/components/editor/article-editor";
import { CommentThread } from "@/components/review/comment-thread";
import { SubmitButton } from "@/components/forms/submit-button";
import { Badge } from "@/components/ui/badge";
import { Callout } from "@/components/ui/callout";
import { dynamicRoute } from "@/lib/route";
import { startRevisionAction } from "@/server/actions/articles";
import { requireUser } from "@/server/auth/session";
import { getEditorData, getTaxonomy } from "@/server/queries/editor";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("editor");
  return { title: t("pageTitle") };
}

export default async function EditArticlePage({ params }: PageProps<"/dashboard/artikler/[id]">) {
  const { id } = await params;
  const user = await requireUser(`/dashboard/artikler/${id}`);
  const [data, taxonomy, t, ts, tc] = await Promise.all([
    getEditorData(user, id),
    getTaxonomy(),
    getTranslations("editor"),
    getTranslations("articleStatus"),
    getTranslations(),
  ]);
  if (!data) notFound();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard/artikler" className="text-sm">
          ← {t("back")}
        </Link>
        <Badge>{ts(data.status as never)}</Badge>
      </div>
      <h1 className="sr-only">{t("pageTitle")}</h1>

      {data.draft ? (
        <ArticleEditor
          articleId={data.articleId}
          draft={data.draft}
          categoryId={data.categoryId}
          tagIds={data.tagIds}
          categories={taxonomy.categories}
          tags={taxonomy.tags}
          media={data.media}
          canSubmit={data.canSubmit}
          canPublish={data.canPublish}
          // Only never-published drafts; the action re-checks the policy.
          canDelete={!data.isPublished && data.status === "DRAFT"}
        />
      ) : (
        <div className="max-w-prose space-y-4">
          <h2 className="text-2xl">{data.lockedTitle}</h2>
          {data.canStartRevision ? (
            <form action={startRevisionAction.bind(null, data.articleId)} className="space-y-2">
              <p className="text-muted-foreground">
                {t(data.status === "PUBLISHED" ? "startRevisionHint" : "startRevisionHintStaff")}
              </p>
              <SubmitButton pendingLabel={tc("common.saving")}>{t("startRevision")}</SubmitButton>
            </form>
          ) : (
            <Callout variant="info" label={tc("content.callout.info")}>
              {t(
                `lockedReason.${data.status === "REJECTED" || data.status === "ARCHIVED" ? data.status : "review"}`,
              )}
            </Callout>
          )}
          <Link href={dynamicRoute(`/dashboard/artikler/${data.articleId}/forhandsvis`)}>
            {t("preview")}
          </Link>
        </div>
      )}
      {data.status !== "DRAFT" && (
        <div className="max-w-3xl rounded-xl border border-border p-6">
          <CommentThread articleId={data.articleId} />
        </div>
      )}
    </div>
  );
}
