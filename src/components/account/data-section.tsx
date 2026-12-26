"use client";

import { useTranslations } from "next-intl";

import { DeleteAccountForm } from "./delete-account-form";

export function DataSection({ canDelete }: { canDelete: boolean }) {
  const t = useTranslations("account");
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
          <DeleteAccountForm />
        ) : (
          <p className="rounded-lg border border-warning-border bg-warning p-4 text-warning-foreground">
            {t("delete.staffBlocked")}
          </p>
        )}
      </section>
    </>
  );
}
