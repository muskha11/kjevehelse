"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { RichTextField } from "@/components/editor/rich-editor";
import { ALL_FEATURES } from "@/components/editor/toolbar";
import { FormStatus } from "@/components/forms/error-summary";
import {
  CheckboxField,
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/lib/form-state";
import type { DocNode } from "@/lib/editor/schema";
import { TOPIC_ICON_NAMES } from "@/lib/validation/content";
import { savePageAction } from "@/server/actions/admin-content";
import type { MediaItem } from "@/server/queries/media";

/** Pages may use everything except citations (they have no reference list). */
const PAGE_FEATURES = { ...ALL_FEATURES, citations: false };

export type PageFormValues = {
  pageId: string;
  kind: "TOPIC" | "STATIC";
  title: string;
  summary: string;
  slug: string;
  seoTitle: string;
  seoDescription: string;
  icon: string;
  sortOrder: string;
  content: DocNode;
};

export function PageForm({ initial, media }: { initial: PageFormValues; media: MediaItem[] }) {
  const t = useTranslations("admin.content");
  const [state, action, pending] = useActionState(savePageAction, initialFormState);
  const v = state.status === "error" ? { ...initial, ...state.values } : initial;
  const e = state.fieldErrors ?? {};
  const labels = {
    title: t("title"),
    summary: t("summary"),
    slug: t("slug"),
    content: t("content"),
    seoTitle: t("seoTitle"),
    seoDescription: t("seoDescription"),
    sortOrder: t("sortOrder"),
  };

  return (
    <form action={action} className="space-y-6" noValidate>
      <FormStatus state={state} labels={labels} />
      <input type="hidden" name="pageId" value={initial.pageId} />
      <TextField
        name="title"
        label={labels.title}
        maxLength={160}
        defaultValue={v.title}
        error={e.title}
      />
      <TextAreaField
        name="summary"
        label={labels.summary}
        hint={t("summaryHint")}
        maxLength={400}
        rows={3}
        defaultValue={v.summary}
        error={e.summary}
      />
      {/* The editor keeps its own state, so content survives a failed save without echoing. */}
      <RichTextField
        name="content"
        label={labels.content}
        initial={initial.content}
        features={PAGE_FEATURES}
        media={media}
        placeholder={t("placeholder")}
        error={e.content ? t(e.content.replace(/^admin\.content\./, "") as never) : undefined}
      />
      <TextField
        name="slug"
        label={labels.slug}
        hint={t("slugHint")}
        maxLength={80}
        defaultValue={v.slug}
        error={e.slug}
      />
      <div className="grid gap-6 sm:grid-cols-2">
        {initial.kind === "TOPIC" && (
          <SelectField
            name="icon"
            label={t("icon")}
            optional
            defaultValue={v.icon}
            options={[
              { value: "", label: t("iconNone") },
              ...TOPIC_ICON_NAMES.map((n) => ({ value: n, label: n })),
            ]}
          />
        )}
        <TextField
          name="sortOrder"
          label={labels.sortOrder}
          hint={t("sortOrderHint")}
          inputMode="numeric"
          defaultValue={v.sortOrder}
          error={e.sortOrder}
        />
      </div>
      <TextField
        name="seoTitle"
        label={labels.seoTitle}
        hint={t("seoTitleHint")}
        optional
        maxLength={70}
        defaultValue={v.seoTitle}
        error={e.seoTitle}
      />
      <TextAreaField
        name="seoDescription"
        label={labels.seoDescription}
        hint={t("seoDescriptionHint")}
        optional
        maxLength={170}
        rows={2}
        defaultValue={v.seoDescription}
        error={e.seoDescription}
      />
      {initial.kind === "TOPIC" && (
        <CheckboxField name="medicalReview" label={t("medicalReview")} />
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" name="intent" value="save" variant="outline" disabled={pending}>
          {pending ? t("saving") : t("saveDraft")}
        </Button>
        <Button type="submit" name="intent" value="publish" disabled={pending}>
          {pending ? t("saving") : t("publish")}
        </Button>
      </div>
    </form>
  );
}
