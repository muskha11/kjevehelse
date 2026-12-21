"use client";

import { useActionState, useId } from "react";

import { FormStatus } from "@/components/forms/error-summary";
import {
  CheckboxField,
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { type FormState, initialFormState } from "@/lib/form-state";

export type FieldSpec =
  | {
      kind: "text" | "email" | "url" | "number" | "datetime-local";
      name: string;
      label: string;
      hint?: string;
      optional?: boolean;
      defaultValue?: string;
      maxLength?: number;
    }
  | {
      kind: "textarea";
      name: string;
      label: string;
      hint?: string;
      optional?: boolean;
      defaultValue?: string;
      rows?: number;
      maxLength?: number;
    }
  | { kind: "checkbox"; name: string; label: string; defaultChecked?: boolean }
  | {
      kind: "select";
      name: string;
      label: string;
      hint?: string;
      optional?: boolean;
      defaultValue?: string;
      options: readonly { value: string; label: string }[];
    }
  | { kind: "hidden"; name: string; value: string }
  | { kind: "heading"; text: string };

/**
 * Declarative form for admin pages: server pages describe the fields, this component wires
 * useActionState, the error summary, per-field errors and refilling values after an error.
 * Pass `key` from the page to reset it after the underlying data changes.
 */
export function SimpleForm({
  action,
  fields,
  submitLabel,
  pendingLabel,
  className = "max-w-2xl space-y-5",
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  fields: readonly FieldSpec[];
  submitLabel: string;
  pendingLabel: string;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  // Unique ids: several of these forms often share a page (one per list row).
  const idPrefix = useId().replace(/:/g, "");
  const errorValues = state.status === "error" ? (state.values ?? {}) : {};
  const e = state.fieldErrors ?? {};
  const labels = Object.fromEntries(
    fields.flatMap((f) => ("label" in f ? [[f.name, f.label] as const] : [])),
  );
  const value = (name: string, fallback?: string) => errorValues[name] ?? fallback;

  return (
    <form action={formAction} className={className} noValidate>
      <FormStatus state={state} labels={labels} idPrefix={idPrefix} />
      {fields.map((f, i) => {
        switch (f.kind) {
          case "hidden":
            return <input key={f.name} type="hidden" name={f.name} value={f.value} />;
          case "heading":
            return (
              <h3 key={`h${i}`} className="pt-2 text-base">
                {f.text}
              </h3>
            );
          case "checkbox":
            return (
              <CheckboxField
                key={f.name}
                idPrefix={idPrefix}
                name={f.name}
                label={f.label}
                error={e[f.name]}
                defaultChecked={
                  state.status === "error" ? errorValues[f.name] === "on" : f.defaultChecked
                }
              />
            );
          case "textarea":
            return (
              <TextAreaField
                key={f.name}
                idPrefix={idPrefix}
                name={f.name}
                label={f.label}
                hint={f.hint}
                optional={f.optional}
                rows={f.rows ?? 4}
                maxLength={f.maxLength}
                defaultValue={value(f.name, f.defaultValue)}
                error={e[f.name]}
              />
            );
          case "select":
            return (
              <SelectField
                key={f.name}
                idPrefix={idPrefix}
                name={f.name}
                label={f.label}
                hint={f.hint}
                optional={f.optional}
                options={[...f.options]}
                defaultValue={value(f.name, f.defaultValue)}
                error={e[f.name]}
              />
            );
          default:
            return (
              <TextField
                key={f.name}
                idPrefix={idPrefix}
                name={f.name}
                type={f.kind}
                label={f.label}
                hint={f.hint}
                optional={f.optional}
                maxLength={f.maxLength}
                defaultValue={value(f.name, f.defaultValue)}
                error={e[f.name]}
              />
            );
        }
      })}
      <SubmitButton pendingLabel={pendingLabel}>{submitLabel}</SubmitButton>
    </form>
  );
}
