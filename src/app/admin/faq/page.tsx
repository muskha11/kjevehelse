import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { InlineAction } from "@/components/admin/inline-action";
import { SimpleForm } from "@/components/admin/simple-form";
import { PageHeader } from "@/components/app/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { dynamicRoute } from "@/lib/route";
import { deleteFaqCategoryAction, saveFaqCategoryAction } from "@/server/actions/admin-content";
import { requireStaff } from "@/server/auth/session";
import { db } from "@/server/db";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.content");
  return { title: t("faqTitle") };
}

export default async function AdminFaqPage() {
  await requireStaff({ action: "content:manage" });
  const [t, tc, categories] = await Promise.all([
    getTranslations("admin.content"),
    getTranslations("common"),
    db.faqCategory.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        items: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          select: { id: true, question: true, published: true },
        },
      },
    }),
  ]);
  const categoryFields = (c?: (typeof categories)[number]) =>
    [
      { kind: "hidden", name: "id", value: c?.id ?? "" },
      { kind: "text", name: "name", label: t("name"), defaultValue: c?.name, maxLength: 80 },
      {
        kind: "text",
        name: "slug",
        label: t("slug"),
        hint: t("slugHint"),
        defaultValue: c?.slug,
        maxLength: 80,
      },
      {
        kind: "text",
        name: "sortOrder",
        label: t("sortOrder"),
        defaultValue: String(c?.sortOrder ?? 0),
      },
    ] as const;

  return (
    <>
      <PageHeader
        title={t("faqTitle")}
        description={t("faqDescription")}
        actions={
          categories.length > 0 && (
            <Link
              href="/admin/faq/ny"
              className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground no-underline"
            >
              {t("newQuestion")}
            </Link>
          )
        }
      />
      <div className="grid gap-8 xl:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          {categories.map((c) => (
            <Card key={c.id}>
              <h2 className="mb-3 text-lg">{c.name}</h2>
              <ol className="divide-y divide-border">
                {c.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                    <Link href={dynamicRoute(`/admin/faq/${item.id}`)} className="text-primary">
                      {item.question}
                    </Link>
                    <Badge variant={item.published ? "success" : "neutral"}>
                      {item.published ? t("published") : t("hidden")}
                    </Badge>
                  </li>
                ))}
              </ol>
            </Card>
          ))}
        </div>
        <section aria-labelledby="faq-categories" className="space-y-4">
          <h2 id="faq-categories" className="text-lg">
            {t("faqCategories")}
          </h2>
          {categories.map((c) => (
            <Card key={c.id} className="p-4">
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
                  {c.name}
                </summary>
                <div className="mt-4 space-y-4">
                  <SimpleForm
                    action={saveFaqCategoryAction}
                    fields={categoryFields(c)}
                    submitLabel={t("save")}
                    pendingLabel={tc("saving")}
                    className="space-y-4"
                  />
                  <InlineAction
                    action={deleteFaqCategoryAction}
                    fields={{ id: c.id }}
                    label={t("deleteItem")}
                    ariaLabel={`${t("deleteItem")}: ${c.name}`}
                    confirm={t("deleteCategoryConfirm", { name: c.name })}
                  />
                </div>
              </details>
            </Card>
          ))}
          <Card className="p-4">
            <h3 className="mb-4 text-base">{t("newFaqCategory")}</h3>
            <SimpleForm
              key={categories.length}
              action={saveFaqCategoryAction}
              fields={categoryFields()}
              submitLabel={t("newFaqCategory")}
              pendingLabel={tc("saving")}
              className="space-y-4"
            />
          </Card>
        </section>
      </div>
    </>
  );
}
