import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { cell, DataTable, EmptyState } from "@/components/admin/list";
import { PageHeader } from "@/components/app/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Pagination, parsePage } from "@/components/ui/pagination";
import { requireStaff } from "@/server/auth/session";
import { db } from "@/server/db";
import {
  AUDIT_PAGE_SIZE,
  auditFiltersFrom,
  auditQueryString,
  auditWhere,
} from "@/server/queries/audit-log";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.audit");
  return { title: t("title") };
}

/** Compact one-line view of before/after JSON; the full value is in the CSV export. */
function summarise(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = JSON.stringify(value);
  return text.length > 160 ? `${text.slice(0, 157)}…` : text;
}

export default async function AuditLogPage({ searchParams }: PageProps<"/admin/logg">) {
  await requireStaff({ action: "audit:read" });
  const sp = await searchParams;
  const filters = auditFiltersFrom((k) => sp[k]);
  const page = parsePage(sp.side);
  const where = auditWhere(filters);
  const [t, format, total, rows] = await Promise.all([
    getTranslations("admin.audit"),
    getFormatter(),
    db.auditLog.count({ where }),
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * AUDIT_PAGE_SIZE,
      take: AUDIT_PAGE_SIZE,
    }),
  ]);
  const qs = auditQueryString(filters);
  const fields = [
    {
      name: "handling",
      label: t("action"),
      hint: t("actionHint"),
      value: filters.action,
      type: "text",
    },
    { name: "aktor", label: t("actor"), value: filters.actor, type: "text" },
    { name: "mal", label: t("target"), hint: t("targetHint"), value: filters.target, type: "text" },
    { name: "fra", label: t("from"), value: filters.from, type: "date" },
    { name: "til", label: t("to"), value: filters.to, type: "date" },
  ];

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <a
            href={`/admin/logg/eksport${qs ? `?${qs}` : ""}`}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 font-semibold no-underline"
          >
            {t("export")}
          </a>
        }
      />
      <form
        role="search"
        aria-label={t("filters")}
        className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto] lg:items-end"
      >
        {fields.map((f) => (
          <div key={f.name}>
            <Label htmlFor={`audit-${f.name}`}>{f.label}</Label>
            <Input
              id={`audit-${f.name}`}
              name={f.name}
              type={f.type}
              defaultValue={f.value}
              aria-describedby={f.hint ? `audit-${f.name}-hint` : undefined}
            />
            {f.hint && (
              <p id={`audit-${f.name}-hint`} className="mt-1 text-xs text-muted-foreground">
                {f.hint}
              </p>
            )}
          </div>
        ))}
        <Button type="submit" variant="outline">
          {t("apply")}
        </Button>
      </form>
      {rows.length === 0 ? (
        <EmptyState>{t("empty")}</EmptyState>
      ) : (
        <DataTable
          caption={t("tableCaption", { count: total })}
          columns={[t("time"), t("action"), t("actor"), t("target"), t("change")]}
        >
          {rows.map((a) => (
            <tr key={a.id}>
              <td className={`${cell} whitespace-nowrap`}>
                <time dateTime={a.createdAt.toISOString()}>
                  {format.dateTime(a.createdAt, { dateStyle: "short", timeStyle: "medium" })}
                </time>
              </td>
              <td className={cell}>
                <code className="font-mono text-sm">{a.action}</code>
              </td>
              <td className={`${cell} break-all`}>{a.actorEmail ?? t("system")}</td>
              <td className={`${cell} break-all`}>
                {a.targetType}
                {a.targetId && (
                  <span className="block font-mono text-xs text-muted-foreground">
                    {a.targetId}
                  </span>
                )}
              </td>
              <td className={`${cell} max-w-md font-mono text-xs break-all`}>
                {a.before !== null && <span className="block">− {summarise(a.before)}</span>}
                {a.after !== null && <span className="block">+ {summarise(a.after)}</span>}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      <Pagination
        page={page}
        totalPages={Math.ceil(total / AUDIT_PAGE_SIZE)}
        basePath="/admin/logg"
        params={{
          handling: filters.action || undefined,
          aktor: filters.actor || undefined,
          mal: filters.target || undefined,
          fra: filters.from || undefined,
          til: filters.to || undefined,
        }}
      />
    </>
  );
}
