"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { SubmitButton } from "@/components/forms/submit-button";
import { initialFormState, type FormState } from "@/lib/form-state";

/**
 * Bulk action bar. Row checkboxes live in the server-rendered table and join this form
 * through their `form` attribute, so the table needs no client JavaScript.
 */
export function BulkActions({
  formId,
  action,
  options,
  labels,
  confirm = {},
}: {
  formId: string;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  options: readonly { value: string; label: string }[];
  labels: { legend: string; apply: string; selectAll: string };
  /** Confirmation text per option value, for permanent actions. */
  confirm?: Record<string, string>;
}) {
  const t = useTranslations();
  const [state, formAction] = useActionState(action, initialFormState);
  const toggleAll = (checked: boolean) => {
    document
      .querySelectorAll<HTMLInputElement>(`input[type=checkbox][name=ids][form="${formId}"]`)
      .forEach((box) => (box.checked = checked));
  };
  return (
    <form
      id={formId}
      action={formAction}
      className="mb-4 flex flex-wrap items-end gap-3"
      onSubmit={(event) => {
        const choice = new FormData(event.currentTarget).get("bulk");
        const question = typeof choice === "string" ? confirm[choice] : undefined;
        if (question && !window.confirm(question)) event.preventDefault();
      }}
    >
      <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
        <input type="checkbox" className="size-5" onChange={(e) => toggleAll(e.target.checked)} />
        {labels.selectAll}
      </label>
      <div>
        <label htmlFor={`${formId}-select`} className="mb-1.5 block text-sm font-semibold">
          {labels.legend}
        </label>
        <select
          id={`${formId}-select`}
          name="bulk"
          className="min-h-11 rounded-lg border border-input bg-surface px-3"
          defaultValue=""
        >
          <option value="" disabled>
            –
          </option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <SubmitButton variant="outline" pendingLabel={labels.apply}>
        {labels.apply}
      </SubmitButton>
      <p
        role="status"
        className={
          state.status === "error" ? "text-sm font-medium text-danger-foreground" : "text-sm"
        }
      >
        {state.message ? t(state.message as never, (state.values ?? {}) as never) : null}
      </p>
    </form>
  );
}
