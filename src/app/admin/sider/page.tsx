import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { cell, DataTable, EmptyState, FilterTabs } from "@/components/admin/list";
import { PageHeader } from "@/components/app/app-shell";
import { SubmitButton } from "@/components/forms/submit-button";
import { Badge } from "@/components/ui/badge";
import { dynamicRoute } from "@/lib/route";
import { oneOf } from "@/lib/search-params";
import { createPageAction } from "@/server/actions/admin-content";
import { requireStaff } from "@/server/auth/session";
import { pagePath } from "@/server/content/pages";
import { db } from "@/server/db";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.content");
  return { title: t("pagesTitle") };
}

const KINDS = ["TOPIC", "STATIC"] as const;

export default async function AdminPagesPage({ searchParams }: PageProps<"/admin/sider">) {
  await requireStaff({ action: "content:manage" });
  const kind = oneOf((await searchParams).type, KINDS, "TOPIC");
  const [t, tc, format, pages] = await Promise.all([
    getTranslations("admin.content"),
    getTranslations("common"),
    getFormatter(),
    db.page.findMany({
      where: { kind },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: {
        publishedRevision: { select: { title: true } },
        revisions: { orderBy: { version: "desc" }, take: 1, select: { id: true, title: true } },
      },
    }),
  ]);

  return (
    <>
      <PageHeader
        title={t("pagesTitle")}
        description={t("pagesDescription")}
        actions={
          <form action={createPageAction}>
            <input type="hidden" name="kind" value={kind} />
            <SubmitButton pendingLabel={tc("saving")}>
              {kind === "TOPIC" ? t("newTopic") : t("newStatic")}
            </SubmitButton>
          </form>
        }
      />
      <div className="mb-6">
        <FilterTabs
          label={t("kindsLabel")}
          current={kind}
          items={KINDS.map((k) => ({ value: k, label: t(`kinds.${k}`) }))}
          href={(k) => `/admin/sider?type=${k}`}
        />
      </div>
      {pages.length === 0 ? (
        <EmptyState>{t("empty")}</EmptyState>
      ) : (
        <DataTable
          caption={t(`kinds.${kind}`)}
          columns={[
            t("colTitle"),
            t("colAddress"),
            t("colStatus"),
            t("colReviewed"),
            t("colOrder"),
          ]}
        >
          {pages.map((p) => {
            const latest = p.revisions[0];
            const pending =
              p.status === "PUBLISHED" && latest && latest.id !== p.publishedRevisionId;
            return (
              <tr key={p.id}>
                <td className={`${cell} font-medium`}>
                  <Link href={dynamicRoute(`/admin/sider/${p.id}`)} className="text-primary">
                    {latest?.title || p.publishedRevision?.title || t("untitled")}
                  </Link>
                </td>
                <td className={`${cell} font-mono text-xs break-all`}>
                  {pagePath(p.kind, p.slug)}
                </td>
                <td className={cell}>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge
                      variant={
                        p.status === "PUBLISHED"
                          ? "success"
                          : p.status === "NEEDS_REVIEW"
                            ? "warning"
                            : "neutral"
                      }
                    >
                      {t(`pageStatus.${p.status}`)}
                    </Badge>
                    {pending && <Badge variant="info">{t("unpublishedChanges")}</Badge>}
                  </div>
                </td>
                <td className={`${cell} whitespace-nowrap`}>
                  {p.medicallyReviewedAt
                    ? format.dateTime(p.medicallyReviewedAt, { dateStyle: "medium" })
                    : t("never")}
                </td>
                <td className={`${cell} tabular-nums`}>{p.sortOrder}</td>
              </tr>
            );
          })}
        </DataTable>
      )}
    </>
  );
}
