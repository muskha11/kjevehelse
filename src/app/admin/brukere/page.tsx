import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { cell, DataTable, EmptyState, FilterTabs, SearchForm } from "@/components/admin/list";
import { PageHeader } from "@/components/app/app-shell";
import { Badge } from "@/components/ui/badge";
import { Pagination, parsePage } from "@/components/ui/pagination";
import { dynamicRoute } from "@/lib/route";
import { oneOf, param } from "@/lib/search-params";
import { requireStaff } from "@/server/auth/session";
import { db } from "@/server/db";
import {
  USER_FILTERS,
  userFilterWhere,
  userRowSelect,
  USERS_PAGE_SIZE,
} from "@/server/queries/admin-users";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.users");
  return { title: t("title") };
}

const STATUS_VARIANT = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "neutral",
  SUSPENDED: "danger",
} as const;

export default async function UsersPage({ searchParams }: PageProps<"/admin/brukere">) {
  await requireStaff({ action: "user:manage" });
  const sp = await searchParams;
  const filter = oneOf(sp.rolle, USER_FILTERS, "all");
  const q = param(sp.q);
  const page = parsePage(sp.side);
  const where = userFilterWhere(filter, q);
  const [t, format, total, rows] = await Promise.all([
    getTranslations("admin.users"),
    getFormatter(),
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * USERS_PAGE_SIZE,
      take: USERS_PAGE_SIZE,
      select: userRowSelect,
    }),
  ]);
  const exportHref = `/admin/brukere/eksport?${new URLSearchParams({ rolle: filter, ...(q && { q }) })}`;

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <a
            href={exportHref}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 font-semibold no-underline"
          >
            {t("export")}
          </a>
        }
      />
      {"slettet" in sp && (
        <p role="status" className="mb-6 rounded-lg bg-tip p-3 text-sm text-tip-foreground">
          {t("deleted")}
        </p>
      )}
      <div className="mb-6 space-y-4">
        <FilterTabs
          label={t("filters")}
          current={filter}
          items={USER_FILTERS.map((f) => ({ value: f, label: t(`filter.${f}`) }))}
          href={(f) => `/admin/brukere?rolle=${f}`}
        />
        <SearchForm label={t("search")} q={q} hidden={{ rolle: filter }} />
      </div>
      {rows.length === 0 ? (
        <EmptyState>{t("empty")}</EmptyState>
      ) : (
        <DataTable
          caption={t("tableCaption", { count: total })}
          columns={[
            t("colName"),
            t("colRole"),
            t("colStatus"),
            t("col2fa"),
            t("colArticles"),
            t("colLastSeen"),
            t("colCreated"),
          ]}
        >
          {rows.map((u) => (
            <tr key={u.id}>
              <td className={cell}>
                <Link
                  href={dynamicRoute(`/admin/brukere/${u.id}`)}
                  className="font-medium text-primary"
                >
                  {u.name}
                </Link>
                <span className="block text-sm break-all text-muted-foreground">{u.email}</span>
              </td>
              <td className={cell}>{t(`roles.${u.role}`)}</td>
              <td className={cell}>
                <Badge variant={STATUS_VARIANT[u.status]}>{t(`status.${u.status}`)}</Badge>
              </td>
              <td className={cell}>{u.twoFactorEnabled ? t("yes") : t("no")}</td>
              <td className={`${cell} tabular-nums`}>{u._count.articles}</td>
              <td className={`${cell} whitespace-nowrap`}>
                {u.sessions[0]
                  ? format.dateTime(u.sessions[0].updatedAt, { dateStyle: "medium" })
                  : "–"}
              </td>
              <td className={`${cell} whitespace-nowrap`}>
                {format.dateTime(u.createdAt, { dateStyle: "medium" })}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      <Pagination
        page={page}
        totalPages={Math.ceil(total / USERS_PAGE_SIZE)}
        basePath="/admin/brukere"
        params={{ rolle: filter, q: q || undefined }}
      />
    </>
  );
}
