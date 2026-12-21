"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { PasswordField } from "@/components/auth/password-field";
import { FormStatus } from "@/components/forms/error-summary";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialFormState } from "@/lib/form-state";
import { changePasswordAction } from "@/server/actions/account";

export function PasswordSection() {
  const t = useTranslations();
  const [state, action] = useActionState(changePasswordAction, initialFormState);
  const e = state.fieldErrors ?? {};
  return (
    <section aria-labelledby="password" className="space-y-4">
      <h2 id="password" className="text-xl">
        {t("account.passwordTitle")}
      </h2>
      <form action={action} className="max-w-md space-y-4" noValidate>
        <FormStatus state={state} />
        <PasswordField
          name="currentPassword"
          label={t("account.currentPassword")}
          autoComplete="current-password"
          error={e.currentPassword}
        />
        <PasswordField
          name="password"
          label={t("account.newPassword")}
          hint={t("auth.passwordHint")}
          autoComplete="new-password"
          error={e.password}
        />
        <PasswordField
          name="passwordConfirm"
          label={t("auth.passwordConfirm")}
          autoComplete="new-password"
          error={e.passwordConfirm}
        />
        <SubmitButton pendingLabel={t("common.saving")}>{t("account.changePassword")}</SubmitButton>
      </form>
    </section>
  );
}
