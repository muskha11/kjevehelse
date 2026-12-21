"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormStatus } from "@/components/forms/error-summary";
import { TextAreaField, TextField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/lib/form-state";
import { ACTIONS_NEEDING_MESSAGE, type ReviewAction } from "@/lib/workflow";
import { reviewAction } from "@/server/actions/review";

const CONFIRM: Partial<Record<ReviewAction, "publish" | "unpublish" | "reject">> = {
  publish: "publish",
  unpublish: "unpublish",
  reject: "reject",
};
const SECONDARY: readonly ReviewAction[] = ["requestChanges", "unschedule", "startReview"];
const DESTRUCTIVE: readonly ReviewAction[] = ["reject", "unpublish"];

/** Editorial decision panel. Only actions the workflow allows in this state are shown. */
export function ReviewActions({
  articleId,
  actions,
  defaultSchedule,
}: {
  articleId: string;
  actions: readonly ReviewAction[];
  defaultSchedule: string;
}) {
  const t = useTranslations("admin.review");
  const [state, formAction, pending] = useActionState(reviewAction, initialFormState);
  const v = state.status === "error" ? (state.values ?? {}) : {};
  const e = state.fieldErrors ?? {};
  const needsMessage = actions.some((a) => ACTIONS_NEEDING_MESSAGE.includes(a));

  if (actions.length === 0) {
    // Keep the outcome of the last decision visible even when nothing more can be done.
    return (
      <div className="space-y-4">
        <FormStatus state={state} />
        <p className="text-muted-foreground">{t("noActions")}</p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <FormStatus state={state} labels={{ message: t("message"), scheduledAt: t("scheduledAt") }} />
      <input type="hidden" name="articleId" value={articleId} />
      {needsMessage && (
        <TextAreaField
          name="message"
          label={t("message")}
          hint={t("messageHint")}
          optional
          rows={5}
          defaultValue={v.message}
          error={e.message}
        />
      )}
      {actions.includes("schedule") && (
        <TextField
          name="scheduledAt"
          type="datetime-local"
          label={t("scheduledAt")}
          optional
          defaultValue={v.scheduledAt ?? defaultSchedule}
          error={e.scheduledAt}
        />
      )}
      <div className="flex flex-wrap gap-2">
        {actions.map((a) => (
          <Button
            key={a}
            type="submit"
            name="action"
            value={a}
            disabled={pending}
            variant={
              DESTRUCTIVE.includes(a)
                ? "danger"
                : SECONDARY.includes(a) || a === "schedule"
                  ? "outline"
                  : "primary"
            }
            onClick={(event) => {
              const key = CONFIRM[a];
              if (key && !window.confirm(t(`confirm.${key}`))) event.preventDefault();
            }}
          >
            {t(`actions.${a}`)}
          </Button>
        ))}
      </div>
    </form>
  );
}
