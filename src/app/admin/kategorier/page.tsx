import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { InlineAction } from "@/components/admin/inline-action";
import { SimpleForm } from "@/components/admin/simple-form";
import { PageHeader } from "@/components/app/app-shell";
import { Card } from "@/components/ui/card";
import {
  deleteCategoryAction,
  deleteTagAction,
  saveCategoryAction,
  saveTagAction,
} from "@/server/actions/admin-content";
import { requireStaff } from "@/server/auth/session";
import { db } from "@/server/db";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.content");
  return { title: t("taxonomyTitle") };
}

export default async function TaxonomyPage() {
  await requireStaff({ action: "content:manage" });
  const [t, tc, categories, tags] = await Promise.all([
    getTranslations("admin.content"),
    getTranslations("common"),
    db.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { articles: true } } },
    }),
    db.tag.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { articles: true } } },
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
        kind: "textarea",
        name: "description",
        label: t("description"),
        optional: true,
        defaultValue: c?.description ?? "",
        rows: 2,
        maxLength: 400,
      },
      {
        kind: "text",
        name: "seoTitle",
        label: t("seoTitle"),
        optional: true,
        defaultValue: c?.seoTitle ?? "",
        maxLength: 70,
      },
      {
        kind: "textarea",
        name: "seoDescription",
        label: t("seoDescription"),
        optional: true,
        defaultValue: c?.seoDescription ?? "",
        rows: 2,
        maxLength: 170,
      },
      {
        kind: "text",
        name: "sortOrder",
        label: t("sortOrder"),
        defaultValue: String(c?.sortOrder ?? 0),
      },
    ] as const;
  const tagFields = (g?: (typeof tags)[number]) =>
    [
      { kind: "hidden", name: "id", value: g?.id ?? "" },
      { kind: "text", name: "name", label: t("name"), defaultValue: g?.name, maxLength: 60 },
      {
        kind: "text",
        name: "slug",
        label: t("slug"),
        hint: t("slugHint"),
        defaultValue: g?.slug,
        maxLength: 80,
      },
      {
        kind: "textarea",
        name: "description",
        label: t("description"),
        optional: true,
        defaultValue: g?.description ?? "",
        rows: 2,
        maxLength: 400,
      },
    ] as const;

  return (
    <>
      <PageHeader title={t("taxonomyTitle")} description={t("taxonomyDescription")} />
      <div className="grid gap-8 xl:grid-cols-2">
        <section aria-labelledby="categories" className="space-y-4">
          <h2 id="categories" className="text-xl">
            {t("categories")}
          </h2>
          {categories.map((c) => (
            <Card key={c.id} className="p-4">
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 font-semibold">
                  <span>{c.name}</span>
                  <span className="text-sm font-normal text-muted-foreground">
                    {t("articleCount", { count: c._count.articles })}
                  </span>
                </summary>
                <div className="mt-4 space-y-4">
                  <SimpleForm
                    action={saveCategoryAction}
                    fields={categoryFields(c)}
                    submitLabel={t("save")}
                    pendingLabel={tc("saving")}
                    className="space-y-4"
                  />
                  <InlineAction
                    action={deleteCategoryAction}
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
            <h3 className="mb-4 text-base">{t("newCategory")}</h3>
            <SimpleForm
              key={categories.length}
              action={saveCategoryAction}
              fields={categoryFields()}
              submitLabel={t("newCategory")}
              pendingLabel={tc("saving")}
              className="space-y-4"
            />
          </Card>
        </section>

        <section aria-labelledby="tags" className="space-y-4">
          <h2 id="tags" className="text-xl">
            {t("tags")}
          </h2>
          {tags.map((g) => (
            <Card key={g.id} className="p-4">
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 font-semibold">
                  <span>{g.name}</span>
                  <span className="text-sm font-normal text-muted-foreground">
                    {t("articleCount", { count: g._count.articles })}
                  </span>
                </summary>
                <div className="mt-4 space-y-4">
                  <SimpleForm
                    action={saveTagAction}
                    fields={tagFields(g)}
                    submitLabel={t("save")}
                    pendingLabel={tc("saving")}
                    className="space-y-4"
                  />
                  <InlineAction
                    action={deleteTagAction}
                    fields={{ id: g.id }}
                    label={t("deleteItem")}
                    ariaLabel={`${t("deleteItem")}: ${g.name}`}
                    confirm={t("deleteTagConfirm", { name: g.name })}
                  />
                </div>
              </details>
            </Card>
          ))}
          <Card className="p-4">
            <h3 className="mb-4 text-base">{t("newTag")}</h3>
            <SimpleForm
              key={tags.length}
              action={saveTagAction}
              fields={tagFields()}
              submitLabel={t("newTag")}
              pendingLabel={tc("saving")}
              className="space-y-4"
            />
          </Card>
        </section>
      </div>
    </>
  );
}
