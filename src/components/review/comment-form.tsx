"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormStatus } from "@/components/forms/error-summary";
import { TextAreaField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialFormState } from "@/lib/form-state";
import { addCommentAction } from "@/server/actions/review";

export function CommentForm({ articleId }: { articleId: string }) {
  const t = useTranslations("admin.review");
  const tc = useTranslations("common");
  const [state, action] = useActionState(addCommentAction, initialFormState);
  return (
    // React resets the form after the action; on error the value comes back via defaultValue.
    <form action={action} className="space-y-3" noValidate>
      <FormStatus state={state} labels={{ body: t("commentLabel") }} />
      <input type="hidden" name="articleId" value={articleId} />
      <TextAreaField
        name="body"
        label={t("commentLabel")}
        rows={4}
        maxLength={4000}
        defaultValue={state.status === "error" ? state.values?.body : undefined}
        error={state.fieldErrors?.body}
      />
      <SubmitButton pendingLabel={tc("saving")}>{t("commentSend")}</SubmitButton>
    </form>
  );
}
