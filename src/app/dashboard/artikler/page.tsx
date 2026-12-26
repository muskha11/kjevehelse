import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { SubmitButton } from "@/components/forms/submit-button";
import { Badge } from "@/components/ui/badge";
import { Callout } from "@/components/ui/callout";
import { dynamicRoute } from "@/lib/route";
import { createArticleAction } from "@/server/actions/articles";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { authorize, can } from "@/server/policy";
import { listOwnArticles } from "@/server/queries/editor";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("myArticles");
  return { title: t("title") };
}

export default async function MyArticlesPage({ searchParams }: PageProps<"/dashboard/artikler">) {
  const user = await requireUser("/dashboard/artikler");
  authorize(user, { action: "article:create" });
  const canPublish = can(user, { action: "article:publishDirect" });
  // Without a profile the byline is only the account name ("Administrator").
  const needsProfile =
    canPublish && (await db.professionalProfile.count({ where: { userId: user.id } })) === 0;
  const [t, tc, ts, format, articles, sp] = await Promise.all([
    getTranslations("myArticles"),
    getTranslations(),
    getTranslations("articleStatus"),
    getFormatter(),
    listOwnArticles(user.id),
    searchParams,
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl">{t("title")}</h1>
          <p className="mt-2 max-w-prose text-muted-foreground">
            {t(canPublish ? "leadAdmin" : "lead")}
          </p>
        </div>
        <form action={createArticleAction}>
          <SubmitButton pendingLabel={tc("common.saving")}>{t("new")}</SubmitButton>
        </form>
      </div>
      {"slettet" in sp && (
        <p role="status" className="rounded-lg bg-tip p-3 text-sm text-tip-foreground">
          {t("deleted")}
        </p>
      )}
      {needsProfile && (
        <Callout variant="info" label={tc("content.callout.info")}>
          {t("profileNotice")} <Link href="/dashboard/profil">{t("profileLink")}</Link>
        </Callout>
      )}
      {user.status === "PENDING" && (
        <Callout variant="info" label={tc("content.callout.info")}>
          {t("pendingNotice")}
        </Callout>
      )}
      {articles.length === 0 ? (
        <p>{t("empty")}</p>
      ) : (
        <div
          className="overflow-x-auto rounded-xl border border-border"
          role="region"
          aria-label={t("title")}
          tabIndex={0}
        >
          <table className="w-full text-left text-sm">
            <thead className="bg-muted">
              <tr>
                <th scope="col" className="px-4 py-3">
                  {t("colTitle")}
                </th>
                <th scope="col" className="px-4 py-3">
                  {t("colStatus")}
                </th>
                <th scope="col" className="px-4 py-3">
                  {t("colUpdated")}
                </th>
                <th scope="col" className="px-4 py-3">
                  {t("colActions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {articles.map((a) => (
                <tr key={a.id} className="border-t border-border">
                  <td className="px-4 py-3 font-medium">{a.title || t("untitled")}</td>
                  <td className="px-4 py-3">
                    <Badge>{ts(a.status as never)}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <time dateTime={a.updatedAt}>
                      {format.dateTime(new Date(a.updatedAt), {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </time>
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex flex-wrap gap-3">
                      <Link href={dynamicRoute(`/dashboard/artikler/${a.id}`)}>
                        {t("edit")}
                        <span className="sr-only">: {a.title || t("untitled")}</span>
                      </Link>
                      {a.isPublished && (
                        <Link href={dynamicRoute(`/artikler/${a.slug}`)}>
                          {t("view")}
                          <span className="sr-only">: {a.title}</span>
                        </Link>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
