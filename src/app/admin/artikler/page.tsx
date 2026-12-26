import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { BulkActions } from "@/components/admin/bulk-actions";
import { cell, DataTable, EmptyState, FilterTabs, SearchForm } from "@/components/admin/list";
import { PageHeader } from "@/components/app/app-shell";
import { SubmitButton } from "@/components/forms/submit-button";
import { Badge } from "@/components/ui/badge";
import { Pagination, parsePage } from "@/components/ui/pagination";
import { dynamicRoute } from "@/lib/route";
import { oneOf, param } from "@/lib/search-params";
import { createArticleAction } from "@/server/actions/articles";
import { bulkArticlesAction } from "@/server/actions/review";
import { requireStaff } from "@/server/auth/session";
import { can } from "@/server/policy";
import {
  ADMIN_ARTICLES_PAGE_SIZE,
  ARTICLE_FILTERS,
  type ArticleFilter,
  listAdminArticles,
} from "@/server/queries/review";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.articles");
  return { title: t("title") };
}

const BADGE = {
  DRAFT: "neutral",
  SUBMITTED: "warning",
  IN_REVIEW: "warning",
  CHANGES_REQUESTED: "info",
  APPROVED: "primary",
  PUBLISHED: "success",
  REJECTED: "danger",
  ARCHIVED: "neutral",
} as const;

export default async function AdminArticlesPage({ searchParams }: PageProps<"/admin/artikler">) {
  const user = await requireStaff({ action: "article:review" });
  const sp = await searchParams;
  const filter = oneOf(sp.status, ARTICLE_FILTERS, "review");
  const q = param(sp.q);
  const page = parsePage(sp.side);
  const [{ total, rows, byStatus }, t, ts, format] = await Promise.all([
    listAdminArticles(filter, q, page),
    getTranslations("admin.articles"),
    getTranslations("articleStatus"),
    getFormatter(),
  ]);
  const count = (f: ArticleFilter) =>
    f === "all"
      ? undefined
      : f === "review"
        ? (byStatus.SUBMITTED ?? 0) + (byStatus.IN_REVIEW ?? 0)
        : (byStatus[f] ?? 0);
  const exportHref = `/admin/artikler/eksport?${new URLSearchParams({ status: filter, ...(q && { q }) })}`;

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <div className="flex flex-wrap gap-3">
            <a
              href={exportHref}
              className="inline-flex min-h-11 items-center rounded-lg border border-input px-4 text-sm font-semibold no-underline"
            >
              {t("export")}
            </a>
            {can(user, { action: "article:publishDirect" }) && (
              <form action={createArticleAction}>
                <SubmitButton pendingLabel={t("creating")}>{t("new")}</SubmitButton>
              </form>
            )}
          </div>
        }
      />
      {"slettet" in sp && (
        <p role="status" className="mb-6 rounded-lg bg-tip p-3 text-sm text-tip-foreground">
          {t("deleted")}
        </p>
      )}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <FilterTabs
          label={t("filters")}
          current={filter}
          items={ARTICLE_FILTERS.map((f) => ({
            value: f,
            label: t(`filter.${f}`),
            count: count(f),
          }))}
          href={(f) => `/admin/artikler?status=${f}`}
        />
        <SearchForm label={t("search")} q={q} hidden={{ status: filter }} />
      </div>

      {rows.length === 0 ? (
        <EmptyState>{t("empty")}</EmptyState>
      ) : (
        <>
          <BulkActions
            formId="bulk-articles"
            action={bulkArticlesAction}
            options={(["unpublish", "feature", "unfeature"] as const).map((v) => ({
              value: v,
              label: t(`bulk.${v}`),
            }))}
            labels={{ legend: t("bulkLabel"), apply: t("bulkApply"), selectAll: t("selectAll") }}
          />
          <DataTable
            caption={t("title")}
            columns={[
              { label: t("colSelect"), srOnly: true, className: "w-12" },
              t("colTitle"),
              t("colAuthor"),
              t("colCategory"),
              t("colStatus"),
              t("colUpdated"),
            ]}
          >
            {rows.map((a) => {
              const title = a.title || t("untitled");
              return (
                <tr key={a.id}>
                  <td className={cell}>
                    <input
                      type="checkbox"
                      name="ids"
                      value={a.id}
                      form="bulk-articles"
                      className="size-5"
                      aria-label={t("select", { title })}
                    />
                  </td>
                  <td className={`${cell} font-medium`}>
                    <Link href={dynamicRoute(`/admin/artikler/${a.id}`)} className="text-primary">
                      {title}
                    </Link>
                  </td>
                  <td className={cell}>{a.author}</td>
                  <td className={cell}>{a.category ?? "–"}</td>
                  <td className={cell}>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant={BADGE[a.status]}>{ts(a.status)}</Badge>
                      {a.live && a.status !== "PUBLISHED" && (
                        <Badge variant="success">{t("live")}</Badge>
                      )}
                      {a.featured && <Badge variant="primary">{t("featured")}</Badge>}
                      {a.scheduledAt && (
                        <Badge variant="info">
                          {t("scheduledFor", {
                            date: format.dateTime(a.scheduledAt, {
                              dateStyle: "short",
                              timeStyle: "short",
                            }),
                          })}
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td className={`${cell} whitespace-nowrap`}>
                    <time dateTime={a.updatedAt.toISOString()}>
                      {format.dateTime(a.updatedAt, { dateStyle: "medium" })}
                    </time>
                  </td>
                </tr>
              );
            })}
          </DataTable>
        </>
      )}
      <Pagination
        page={page}
        totalPages={Math.ceil(total / ADMIN_ARTICLES_PAGE_SIZE)}
        basePath="/admin/artikler"
        params={{ status: filter, q: q || undefined }}
      />
    </>
  );
}
