"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import type { FormState } from "@/lib/form-state";

/**
 * GOV.UK-style error summary: receives focus after a failed submit and links to each field.
 * Also shows form-level messages (success or error) in a live region.
 */
export function FormStatus({
  state,
  labels,
  idPrefix,
}: {
  state: FormState;
  labels?: Record<string, string>;
  /** Must match the fields' idPrefix so the summary links reach them. */
  idPrefix?: string;
}) {
  const t = useTranslations();
  const ref = useRef<HTMLDivElement>(null);
  const fieldErrors = Object.entries(state.fieldErrors ?? {});

  useEffect(() => {
    if (state.status !== "idle") ref.current?.focus();
  }, [state]);

  if (state.status === "idle") return <div aria-live="polite" />;

  const isError = state.status === "error";
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role={isError ? "alert" : "status"}
      className={
        isError
          ? "rounded-lg border border-danger-border bg-danger p-4 text-danger-foreground"
          : "rounded-lg border border-tip-border bg-tip p-4 text-tip-foreground"
      }
    >
      {state.message && <p className="font-semibold">{t(state.message as never)}</p>}
      {isError && fieldErrors.length > 0 && (
        <>
          {!state.message && <p className="font-semibold">{t("errors.validation")}</p>}
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {fieldErrors.map(([field, key]) => (
              <li key={field}>
                <a href={`#${idPrefix ? `${idPrefix}-${field}` : field}`} className="underline">
                  {labels?.[field] ? `${labels[field]}: ` : ""}
                  {t(key as never)}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
