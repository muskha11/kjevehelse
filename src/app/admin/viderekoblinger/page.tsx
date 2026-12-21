import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { ConfirmButton } from "@/components/admin/confirm-button";
import { cell, DataTable, EmptyState } from "@/components/admin/list";
import { SimpleForm } from "@/components/admin/simple-form";
import { PageHeader } from "@/components/app/app-shell";
import { Card } from "@/components/ui/card";
import { createRedirectAction, deleteRedirectAction } from "@/server/actions/admin-site";
import { requireStaff } from "@/server/auth/session";
import { db } from "@/server/db";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.redirects");
  return { title: t("title") };
}

export default async function RedirectsPage() {
  await requireStaff({ action: "redirects:manage" });
  const [t, tc, redirects] = await Promise.all([
    getTranslations("admin.redirects"),
    getTranslations("common"),
    db.redirect.findMany({ orderBy: { createdAt: "desc" }, take: 500 }),
  ]);
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <div className="grid gap-6 xl:grid-cols-[1fr_2fr]">
        <Card>
          <h2 className="mb-4 text-lg">{t("add")}</h2>
          <SimpleForm
            key={redirects.length}
            action={createRedirectAction}
            submitLabel={t("save")}
            pendingLabel={tc("saving")}
            className="space-y-5"
            fields={[
              {
                kind: "text",
                name: "fromPath",
                label: t("from"),
                hint: t("fromHint"),
                maxLength: 300,
              },
              { kind: "text", name: "toPath", label: t("to"), hint: t("toHint"), maxLength: 500 },
              { kind: "checkbox", name: "permanent", label: t("permanent"), defaultChecked: true },
            ]}
          />
        </Card>
        <div>
          {redirects.length === 0 ? (
            <EmptyState>{t("empty")}</EmptyState>
          ) : (
            <DataTable
              caption={t("title")}
              columns={[
                t("colFrom"),
                t("colTo"),
                t("colType"),
                t("colHits"),
                { label: t("colActions"), srOnly: true },
              ]}
            >
              {redirects.map((r) => (
                <tr key={r.id}>
                  <td className={`${cell} font-mono break-all`}>{r.fromPath}</td>
                  <td className={`${cell} font-mono break-all`}>{r.toPath}</td>
                  <td className={cell}>{r.permanent ? t("typePermanent") : t("typeTemporary")}</td>
                  <td className={`${cell} tabular-nums`}>{r.hits}</td>
                  <td className={cell}>
                    <form action={deleteRedirectAction}>
                      <input type="hidden" name="id" value={r.id} />
                      <ConfirmButton
                        variant="ghost"
                        size="sm"
                        confirm={t("deleteLabel", { from: r.fromPath })}
                        aria-label={t("deleteLabel", { from: r.fromPath })}
                      >
                        {t("delete")}
                      </ConfirmButton>
                    </form>
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </div>
      </div>
    </>
  );
}
