"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormStatus } from "@/components/forms/error-summary";
import { TextField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialFormState } from "@/lib/form-state";
import {
  forgotPasswordAction,
  resendVerificationAction,
  resetPasswordAction,
} from "@/server/actions/auth";

import { PasswordField } from "./password-field";

export function ForgotPasswordForm() {
  const t = useTranslations("auth");
  const [state, action] = useActionState(forgotPasswordAction, initialFormState);
  return (
    <form action={action} className="space-y-5" noValidate>
      <FormStatus state={state} />
      {state.status !== "success" && (
        <>
          <TextField
            name="email"
            label={t("email")}
            type="email"
            autoComplete="email"
            error={state.fieldErrors?.email}
          />
          <SubmitButton pendingLabel={t("resending")} className="w-full">
            {t("forgotButton")}
          </SubmitButton>
        </>
      )}
    </form>
  );
}

export function ResendVerificationForm() {
  const t = useTranslations("auth");
  const [state, action] = useActionState(resendVerificationAction, initialFormState);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormStatus state={state} />
      <TextField
        name="email"
        label={t("email")}
        type="email"
        autoComplete="email"
        error={state.fieldErrors?.email}
      />
      <SubmitButton pendingLabel={t("resending")} variant="outline">
        {t("resendButton")}
      </SubmitButton>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState(resetPasswordAction, initialFormState);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5" noValidate>
      <FormStatus
        state={state}
        labels={{ password: t("password"), passwordConfirm: t("passwordConfirm") }}
      />
      <input type="hidden" name="token" value={token} />
      <PasswordField
        name="password"
        label={t("password")}
        hint={t("passwordHint")}
        autoComplete="new-password"
        error={e.password}
      />
      <PasswordField
        name="passwordConfirm"
        label={t("passwordConfirm")}
        autoComplete="new-password"
        error={e.passwordConfirm}
      />
      <SubmitButton pendingLabel={t("verifying")} className="w-full">
        {t("resetButton")}
      </SubmitButton>
    </form>
  );
}
