import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { BulkActions } from "@/components/admin/bulk-actions";
import { cell, DataTable, EmptyState, FilterTabs, SearchForm } from "@/components/admin/list";
import { PageHeader } from "@/components/app/app-shell";
import { Badge } from "@/components/ui/badge";
import { Pagination, parsePage } from "@/components/ui/pagination";
import type { Prisma } from "@/generated/prisma/client";
import { dynamicRoute } from "@/lib/route";
import { oneOf, param } from "@/lib/search-params";
import { bulkMessagesAction } from "@/server/actions/admin-site";
import { requireStaff } from "@/server/auth/session";
import { db } from "@/server/db";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.inbox");
  return { title: t("title") };
}

const FILTERS = ["NEW", "READ", "REPLIED", "ARCHIVED", "SPAM", "all"] as const;
const PAGE_SIZE = 30;

export default async function InboxPage({ searchParams }: PageProps<"/admin/meldinger">) {
  await requireStaff({ action: "contact:read" });
  const sp = await searchParams;
  const filter = oneOf(sp.status, FILTERS, "NEW");
  const q = param(sp.q);
  const page = parsePage(sp.side);
  const where: Prisma.ContactMessageWhereInput = {
    ...(filter !== "all" && { status: filter }),
    ...(q && {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { subject: { contains: q, mode: "insensitive" } },
        { message: { contains: q, mode: "insensitive" } },
      ],
    }),
  };
  const [t, format, total, rows, counts] = await Promise.all([
    getTranslations("admin.inbox"),
    getFormatter(),
    db.contactMessage.count({ where }),
    db.contactMessage.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, name: true, email: true, subject: true, status: true, createdAt: true },
    }),
    db.contactMessage.groupBy({ by: ["status"], _count: true }),
  ]);
  const byStatus = Object.fromEntries(counts.map((c) => [c.status, c._count]));

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <FilterTabs
          label={t("filters")}
          current={filter}
          items={FILTERS.map((f) => ({
            value: f,
            label: t(`filter.${f}`),
            count: f === "all" ? undefined : (byStatus[f] ?? 0),
          }))}
          href={(f) => `/admin/meldinger?status=${f}`}
        />
        <SearchForm label={t("search")} q={q} hidden={{ status: filter }} />
      </div>
      {rows.length === 0 ? (
        <EmptyState>{t("empty")}</EmptyState>
      ) : (
        <>
          <BulkActions
            formId="bulk-messages"
            action={bulkMessagesAction}
            options={(["READ", "ARCHIVED", "SPAM", "delete"] as const).map((v) => ({
              value: v,
              label: t(`bulk.${v}`),
            }))}
            labels={{ legend: t("bulkLabel"), apply: t("bulkApply"), selectAll: t("selectAll") }}
            confirm={{ delete: t("deleteConfirm") }}
          />
          <DataTable
            caption={t("title")}
            columns={[
              { label: t("colSelect"), srOnly: true, className: "w-12" },
              t("colFrom"),
              t("colSubject"),
              t("colStatus"),
              t("colReceived"),
            ]}
          >
            {rows.map((m) => (
              <tr key={m.id} className={m.status === "NEW" ? "font-semibold" : undefined}>
                <td className={cell}>
                  <input
                    type="checkbox"
                    name="ids"
                    value={m.id}
                    form="bulk-messages"
                    className="size-5"
                    aria-label={t("select", { subject: m.subject })}
                  />
                </td>
                <td className={cell}>
                  {m.name}
                  <span className="block font-normal text-muted-foreground">{m.email}</span>
                </td>
                <td className={cell}>
                  <Link href={dynamicRoute(`/admin/meldinger/${m.id}`)} className="text-primary">
                    {m.subject}
                  </Link>
                </td>
                <td className={cell}>
                  <Badge
                    variant={
                      m.status === "NEW" ? "warning" : m.status === "SPAM" ? "danger" : "neutral"
                    }
                  >
                    {t(`status.${m.status}`)}
                  </Badge>
                </td>
                <td className={`${cell} font-normal whitespace-nowrap`}>
                  <time dateTime={m.createdAt.toISOString()}>
                    {format.dateTime(m.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                  </time>
                </td>
              </tr>
            ))}
          </DataTable>
        </>
      )}
      <Pagination
        page={page}
        totalPages={Math.ceil(total / PAGE_SIZE)}
        basePath="/admin/meldinger"
        params={{ status: filter, q: q || undefined }}
      />
    </>
  );
}
