"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormStatus } from "@/components/forms/error-summary";
import { TextField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialFormState } from "@/lib/form-state";
import { deleteAccountAction } from "@/server/actions/gdpr";

export function DataSection({ canDelete }: { canDelete: boolean }) {
  const t = useTranslations("account");
  const [state, action] = useActionState(deleteAccountAction, initialFormState);
  const e = state.fieldErrors ?? {};
  return (
    <>
      <section aria-labelledby="data-heading" className="space-y-4">
        <h2 id="data-heading" className="text-xl">
          {t("data.title")}
        </h2>
        <p className="max-w-prose">{t("data.exportIntro")}</p>
        {/* A plain link on purpose: the route handler answers with a file download, which
            client-side navigation cannot handle. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/dashboard/konto/eksport"
          className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 font-semibold no-underline"
        >
          {t("data.export")}
        </a>
      </section>
      <section aria-labelledby="delete-heading" className="space-y-4">
        <h2 id="delete-heading" className="text-xl">
          {t("delete.title")}
        </h2>
        <p className="max-w-prose">{t("delete.intro")}</p>
        {canDelete ? (
          <form action={action} className="max-w-md space-y-4" noValidate>
            <FormStatus
              state={state}
              labels={{ password: t("delete.password"), confirm: t("delete.confirm") }}
            />
            <TextField
              name="password"
              idPrefix="delete"
              type="password"
              autoComplete="current-password"
              label={t("delete.password")}
              error={e.password}
            />
            <TextField
              name="confirm"
              idPrefix="delete"
              autoComplete="off"
              label={t("delete.confirm")}
              error={e.confirm}
            />
            <SubmitButton variant="danger" pendingLabel={t("delete.pending")}>
              {t("delete.submit")}
            </SubmitButton>
          </form>
        ) : (
          <p className="rounded-lg border border-warning-border bg-warning p-4 text-warning-foreground">
            {t("delete.staffBlocked")}
          </p>
        )}
      </section>
    </>
  );
}
