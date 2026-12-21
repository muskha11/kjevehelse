import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { ConfirmButton } from "@/components/admin/confirm-button";
import { FaqForm } from "@/components/admin/faq-form";
import { PageHeader } from "@/components/app/app-shell";
import { emptyDoc, parseDoc, shortDocSchema } from "@/lib/editor/schema";
import { deleteFaqItemAction } from "@/server/actions/admin-content";
import { requireStaff } from "@/server/auth/session";
import { db } from "@/server/db";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.content");
  return { title: t("editQuestion") };
}

/** `/admin/faq/ny` creates a question; any other id edits one. */
export default async function FaqItemPage({ params }: PageProps<"/admin/faq/[id]">) {
  await requireStaff({ action: "content:manage" });
  const { id } = await params;
  const isNew = id === "ny";
  const [t, categories, item] = await Promise.all([
    getTranslations("admin.content"),
    db.faqCategory.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    isNew ? null : db.faqItem.findUnique({ where: { id } }),
  ]);
  if (!isNew && !item) notFound();
  if (categories.length === 0) notFound();

  return (
    <>
      <Link href="/admin/faq" className="mb-4 inline-block text-sm">
        ← {t("backFaq")}
      </Link>
      <PageHeader title={isNew ? t("newQuestion") : t("editQuestion")} />
      <FaqForm
        categories={categories.map((c) => ({ value: c.id, label: c.name }))}
        initial={{
          id: item?.id ?? "",
          categoryId: item?.categoryId ?? categories[0]!.id,
          question: item?.question ?? "",
          answer: item ? parseDoc(item.answer, shortDocSchema) : emptyDoc,
          published: item?.published ?? false,
          sortOrder: String(item?.sortOrder ?? 0),
        }}
      />
      {item && (
        <form action={deleteFaqItemAction} className="mt-8 border-t border-border pt-6">
          <input type="hidden" name="id" value={item.id} />
          <ConfirmButton variant="danger" confirm={t("deleteQuestionConfirm")}>
            {t("deleteQuestion")}
          </ConfirmButton>
        </form>
      )}
    </>
  );
}
