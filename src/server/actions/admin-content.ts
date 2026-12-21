"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { Prisma } from "@/generated/prisma/client";
import { docToPlainText } from "@/lib/editor/analyze";
import { type DocNode, parseDoc, shortDocSchema } from "@/lib/editor/schema";
import { echoValues, fieldErrorsFrom, type FormState } from "@/lib/form-state";
import {
  categorySchema,
  faqCategorySchema,
  faqItemSchema,
  pageSchema,
  tagSchema,
} from "@/lib/validation/content";

import { audit } from "../audit";
import { actionUser } from "../auth/session";
import { TAGS } from "../cache-tags";
import { recordMove } from "../content/redirect-move";
import {
  createPage,
  deletePage,
  PageInputError,
  restorePageRevision,
  savePage,
  unpublishPage,
} from "../content/pages";
import { db } from "../db";
import { log } from "../log";
import { authorize } from "../policy";

const id = z.string().min(1).max(100);
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");

function invalid(error: z.ZodError, formData: FormData): FormState {
  return {
    status: "error",
    message: "errors.validation",
    fieldErrors: fieldErrorsFrom(error),
    values: echoValues(formData),
  };
}

/** Unique-constraint violations become a field error instead of a 500. */
function uniqueViolation(err: unknown, field: string, formData: FormData): FormState | null {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    return {
      status: "error",
      message: "errors.validation",
      fieldErrors: { [field]: "admin.content.errors.slugTaken" },
      values: echoValues(formData),
    };
  }
  return null;
}

async function staff() {
  const user = await actionUser();
  authorize(user, { action: "content:manage" });
  return user;
}

/* ---------- Pages ---------- */

export async function createPageAction(formData: FormData): Promise<void> {
  const kind = z.enum(["TOPIC", "STATIC"]).parse(formData.get("kind"));
  const pageId = await createPage(await actionUser(), kind);
  redirect(`/admin/sider/${pageId}`);
}

export async function savePageAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = pageSchema.safeParse({
    ...Object.fromEntries(
      [
        "pageId",
        "title",
        "summary",
        "slug",
        "seoTitle",
        "seoDescription",
        "icon",
        "sortOrder",
        "content",
        "intent",
      ].map((k) => [k, str(formData, k)]),
    ),
    medicalReview: formData.get("medicalReview") === "on",
  });
  if (!parsed.success) return invalid(parsed.error, formData);
  try {
    const { published } = await savePage(await actionUser(), parsed.data);
    revalidatePath(`/admin/sider/${parsed.data.pageId}`);
    revalidatePath("/admin/sider");
    return {
      status: "success",
      message: published ? "admin.content.pagePublished" : "admin.content.pageSaved",
    };
  } catch (err) {
    if (err instanceof PageInputError) {
      return {
        status: "error",
        message: "errors.validation",
        fieldErrors: { [err.field]: err.key },
        values: echoValues(formData),
      };
    }
    log.error({ err }, "page save failed");
    return { status: "error", message: "errors.generic", values: echoValues(formData) };
  }
}

export async function unpublishPageAction(formData: FormData): Promise<void> {
  const pageId = id.parse(formData.get("pageId"));
  await unpublishPage(await actionUser(), pageId);
  revalidatePath(`/admin/sider/${pageId}`);
}

export async function restorePageRevisionAction(formData: FormData): Promise<void> {
  const { pageId, revisionId } = z
    .object({ pageId: id, revisionId: id })
    .parse(Object.fromEntries(formData));
  const version = await restorePageRevision(await actionUser(), pageId, revisionId);
  revalidatePath(`/admin/sider/${pageId}`);
  // The marker remounts the form so the editor shows the restored content.
  redirect(`/admin/sider/${pageId}?gjenopprettet=${version}`);
}

export async function deletePageAction(formData: FormData): Promise<void> {
  await deletePage(await actionUser(), id.parse(formData.get("pageId")));
  redirect("/admin/sider");
}

/* ---------- Categories and tags ---------- */

function revalidateTaxonomy() {
  revalidateTag(TAGS.taxonomy, { expire: 0 });
  revalidateTag(TAGS.articles, { expire: 0 });
  revalidatePath("/admin/kategorier");
}

export async function saveCategoryAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await staff();
  const parsed = categorySchema.safeParse(
    Object.fromEntries(
      ["id", "name", "slug", "description", "seoTitle", "seoDescription", "sortOrder"].map((k) => [
        k,
        str(formData, k),
      ]),
    ),
  );
  if (!parsed.success) return invalid(parsed.error, formData);
  const { id: categoryId, ...data } = parsed.data;
  const fields = {
    ...data,
    description: data.description || null,
    seoTitle: data.seoTitle || null,
    seoDescription: data.seoDescription || null,
  };
  try {
    await db.$transaction(async (tx) => {
      if (categoryId) {
        const before = await tx.category.findUniqueOrThrow({ where: { id: categoryId } });
        await tx.category.update({ where: { id: categoryId }, data: fields });
        await recordMove(tx, `/kategori/${before.slug}`, `/kategori/${fields.slug}`);
        await audit(
          {
            actor: user,
            action: "category.update",
            targetType: "Category",
            targetId: categoryId,
            before,
            after: fields,
          },
          tx,
        );
      } else {
        const created = await tx.category.create({ data: fields });
        await audit(
          {
            actor: user,
            action: "category.create",
            targetType: "Category",
            targetId: created.id,
            after: fields,
          },
          tx,
        );
      }
    });
  } catch (err) {
    const unique = uniqueViolation(err, "slug", formData);
    if (unique) return unique;
    throw err;
  }
  revalidateTag(TAGS.redirects, { expire: 0 });
  revalidateTaxonomy();
  return { status: "success", message: "admin.content.categorySaved" };
}

/** Categories in use cannot be deleted (articles would silently lose their category). */
export async function deleteCategoryAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await staff();
  const categoryId = id.parse(formData.get("id"));
  const inUse = await db.article.count({ where: { categoryId } });
  if (inUse > 0)
    return {
      status: "error",
      message: "admin.content.categoryInUse",
      values: { count: String(inUse) },
    };
  const removed = await db.category.delete({ where: { id: categoryId } });
  await audit({
    actor: user,
    action: "category.delete",
    targetType: "Category",
    targetId: categoryId,
    before: removed,
  });
  revalidateTaxonomy();
  return { status: "success", message: "admin.content.deleted" };
}

export async function saveTagAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await staff();
  const parsed = tagSchema.safeParse(
    Object.fromEntries(["id", "name", "slug", "description"].map((k) => [k, str(formData, k)])),
  );
  if (!parsed.success) return invalid(parsed.error, formData);
  const { id: tagId, ...data } = parsed.data;
  const fields = { ...data, description: data.description || null };
  try {
    await db.$transaction(async (tx) => {
      if (tagId) {
        const before = await tx.tag.findUniqueOrThrow({ where: { id: tagId } });
        await tx.tag.update({ where: { id: tagId }, data: fields });
        await recordMove(tx, `/emne/${before.slug}`, `/emne/${fields.slug}`);
        await audit(
          {
            actor: user,
            action: "tag.update",
            targetType: "Tag",
            targetId: tagId,
            before,
            after: fields,
          },
          tx,
        );
      } else {
        const created = await tx.tag.create({ data: fields });
        await audit(
          {
            actor: user,
            action: "tag.create",
            targetType: "Tag",
            targetId: created.id,
            after: fields,
          },
          tx,
        );
      }
    });
  } catch (err) {
    const unique = uniqueViolation(err, "slug", formData);
    if (unique) return unique;
    throw err;
  }
  revalidateTag(TAGS.redirects, { expire: 0 });
  revalidateTaxonomy();
  return { status: "success", message: "admin.content.tagSaved" };
}

export async function deleteTagAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await staff();
  const tagId = id.parse(formData.get("id"));
  const removed = await db.tag.delete({ where: { id: tagId } });
  await audit({
    actor: user,
    action: "tag.delete",
    targetType: "Tag",
    targetId: tagId,
    before: removed,
  });
  revalidateTaxonomy();
  return { status: "success", message: "admin.content.deleted" };
}

/* ---------- FAQ ---------- */

function revalidateFaq() {
  revalidateTag(TAGS.faq, { expire: 0 });
  revalidatePath("/admin/faq");
}

export async function saveFaqCategoryAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await staff();
  const parsed = faqCategorySchema.safeParse(
    Object.fromEntries(["id", "name", "slug", "sortOrder"].map((k) => [k, str(formData, k)])),
  );
  if (!parsed.success) return invalid(parsed.error, formData);
  const { id: categoryId, ...data } = parsed.data;
  try {
    const saved = categoryId
      ? await db.faqCategory.update({ where: { id: categoryId }, data })
      : await db.faqCategory.create({ data });
    await audit({
      actor: user,
      action: categoryId ? "faqCategory.update" : "faqCategory.create",
      targetType: "FaqCategory",
      targetId: saved.id,
      after: data,
    });
  } catch (err) {
    const unique = uniqueViolation(err, "slug", formData);
    if (unique) return unique;
    throw err;
  }
  revalidateFaq();
  return { status: "success", message: "admin.content.faqCategorySaved" };
}

export async function deleteFaqCategoryAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await staff();
  const categoryId = id.parse(formData.get("id"));
  const items = await db.faqItem.count({ where: { categoryId } });
  if (items > 0)
    return {
      status: "error",
      message: "admin.content.faqCategoryInUse",
      values: { count: String(items) },
    };
  await db.faqCategory.delete({ where: { id: categoryId } });
  await audit({
    actor: user,
    action: "faqCategory.delete",
    targetType: "FaqCategory",
    targetId: categoryId,
  });
  revalidateFaq();
  return { status: "success", message: "admin.content.deleted" };
}

export async function saveFaqItemAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await staff();
  const parsed = faqItemSchema.safeParse({
    ...Object.fromEntries(
      ["id", "categoryId", "question", "answer", "sortOrder"].map((k) => [k, str(formData, k)]),
    ),
    published: formData.get("published") === "on",
  });
  if (!parsed.success) return invalid(parsed.error, formData);
  let answer: DocNode;
  try {
    answer = parseDoc(JSON.parse(parsed.data.answer), shortDocSchema);
  } catch {
    return {
      status: "error",
      message: "errors.validation",
      fieldErrors: { answer: "admin.content.errors.content" },
      values: echoValues(formData),
    };
  }
  const answerText = docToPlainText(answer).trim();
  if (answerText.length < 10) {
    return {
      status: "error",
      message: "errors.validation",
      fieldErrors: { answer: "admin.content.errors.answer" },
      values: echoValues(formData),
    };
  }
  const { id: itemId, answer: _raw, ...rest } = parsed.data;
  const data = { ...rest, answer: answer as unknown as Prisma.InputJsonValue, answerText };
  const saved = itemId
    ? await db.faqItem.update({ where: { id: itemId }, data })
    : await db.faqItem.create({ data });
  await audit({
    actor: user,
    action: itemId ? "faq.update" : "faq.create",
    targetType: "FaqItem",
    targetId: saved.id,
    after: { question: rest.question, published: rest.published },
  });
  revalidateFaq();
  if (!itemId) redirect(`/admin/faq/${saved.id}`);
  revalidatePath(`/admin/faq/${saved.id}`);
  return { status: "success", message: "admin.content.faqSaved" };
}

export async function deleteFaqItemAction(formData: FormData): Promise<void> {
  const user = await staff();
  const itemId = id.parse(formData.get("id"));
  await db.faqItem.delete({ where: { id: itemId } });
  await audit({ actor: user, action: "faq.delete", targetType: "FaqItem", targetId: itemId });
  revalidateFaq();
  redirect("/admin/faq");
}
