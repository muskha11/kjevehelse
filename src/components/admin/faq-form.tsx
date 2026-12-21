"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { RichTextField } from "@/components/editor/rich-editor";
import { FormStatus } from "@/components/forms/error-summary";
import { CheckboxField, SelectField, TextField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import type { DocNode } from "@/lib/editor/schema";
import { initialFormState } from "@/lib/form-state";
import { saveFaqItemAction } from "@/server/actions/admin-content";

/** FAQ answers use the restricted schema: text, links, lists, quotes and callouts. */
const FAQ_FEATURES = { headings: false, tables: false, media: false, citations: false };

export function FaqForm({
  initial,
  categories,
}: {
  initial: {
    id: string;
    categoryId: string;
    question: string;
    answer: DocNode;
    published: boolean;
    sortOrder: string;
  };
  categories: { value: string; label: string }[];
}) {
  const t = useTranslations("admin.content");
  const tc = useTranslations("common");
  const [state, action] = useActionState(saveFaqItemAction, initialFormState);
  const v = state.status === "error" ? (state.values ?? {}) : {};
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="max-w-3xl space-y-6" noValidate>
      <FormStatus
        state={state}
        labels={{
          question: t("question"),
          answer: t("answer"),
          categoryId: t("faqCategory"),
          sortOrder: t("sortOrder"),
        }}
      />
      <input type="hidden" name="id" value={initial.id} />
      <TextField
        name="question"
        label={t("question")}
        maxLength={300}
        defaultValue={v.question ?? initial.question}
        error={e.question}
      />
      <RichTextField
        name="answer"
        label={t("answer")}
        hint={t("answerHint")}
        initial={initial.answer}
        features={FAQ_FEATURES}
        placeholder={t("placeholder")}
        error={e.answer ? t(e.answer.replace(/^admin\.content\./, "") as never) : undefined}
      />
      <div className="grid gap-6 sm:grid-cols-2">
        <SelectField
          name="categoryId"
          label={t("faqCategory")}
          options={categories}
          defaultValue={v.categoryId ?? initial.categoryId}
          error={e.categoryId}
        />
        <TextField
          name="sortOrder"
          label={t("sortOrder")}
          hint={t("sortOrderHint")}
          inputMode="numeric"
          defaultValue={v.sortOrder ?? initial.sortOrder}
          error={e.sortOrder}
        />
      </div>
      <CheckboxField
        name="published"
        label={t("faqPublished")}
        defaultChecked={state.status === "error" ? v.published === "on" : initial.published}
      />
      <SubmitButton pendingLabel={tc("saving")}>{t("save")}</SubmitButton>
    </form>
  );
}
