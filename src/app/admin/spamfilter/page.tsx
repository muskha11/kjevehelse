import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/admin/list";
import { SimpleForm } from "@/components/admin/simple-form";
import { PageHeader } from "@/components/app/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { addBannedWordAction, removeBannedWordAction } from "@/server/actions/admin-site";
import { requireStaff } from "@/server/auth/session";
import { db } from "@/server/db";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.spam");
  return { title: t("title") };
}

export default async function SpamFilterPage() {
  await requireStaff({ action: "settings:manage" });
  const [t, tc, words] = await Promise.all([
    getTranslations("admin.spam"),
    getTranslations("common"),
    db.bannedWord.findMany({ orderBy: { word: "asc" } }),
  ]);
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <SimpleForm
            key={words.length}
            action={addBannedWordAction}
            submitLabel={t("add")}
            pendingLabel={tc("saving")}
            className="space-y-5"
            fields={[
              { kind: "text", name: "word", label: t("word"), hint: t("wordHint"), maxLength: 60 },
            ]}
          />
        </Card>
        <Card>
          <h2 className="mb-4 text-lg">{t("list")}</h2>
          {words.length === 0 ? (
            <EmptyState>{t("empty")}</EmptyState>
          ) : (
            <ul className="divide-y divide-border">
              {words.map((w) => (
                <li key={w.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="break-all">{w.word}</span>
                  <form action={removeBannedWordAction}>
                    <input type="hidden" name="id" value={w.id} />
                    <Button
                      type="submit"
                      variant="ghost"
                      size="sm"
                      aria-label={t("removeLabel", { word: w.word })}
                    >
                      {t("remove")}
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
