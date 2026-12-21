"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { Button, type ButtonProps } from "@/components/ui/button";
import { type FormState, initialFormState } from "@/lib/form-state";

/** A one-button form (e.g. delete) that confirms first and reports the outcome inline. */
export function InlineAction({
  action,
  fields,
  label,
  confirm,
  variant = "ghost",
  ariaLabel,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  fields: Record<string, string>;
  label: string;
  confirm?: string;
  variant?: ButtonProps["variant"];
  ariaLabel?: string;
}) {
  const t = useTranslations();
  const [state, formAction, pending] = useActionState(action, initialFormState);
  return (
    <form action={formAction} className="inline-flex flex-col items-start gap-1">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Button
        type="submit"
        size="sm"
        variant={variant}
        disabled={pending}
        aria-label={ariaLabel}
        onClick={(e) => {
          if (confirm && !window.confirm(confirm)) e.preventDefault();
        }}
      >
        {label}
      </Button>
      {state.status === "error" && state.message && (
        <p role="alert" className="text-sm font-medium text-danger-foreground">
          {t(state.message as never, (state.values ?? {}) as never)}
        </p>
      )}
    </form>
  );
}
