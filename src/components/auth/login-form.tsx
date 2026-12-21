"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormStatus } from "@/components/forms/error-summary";
import { TextField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialFormState } from "@/lib/form-state";
import { loginAction } from "@/server/actions/auth";

import { PasswordField } from "./password-field";

export function LoginForm({ next }: { next?: string }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState(loginAction, initialFormState);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5" noValidate>
      <FormStatus state={state} labels={{ email: t("email"), password: t("password") }} />
      <input type="hidden" name="next" value={next ?? ""} />
      <TextField
        name="email"
        label={t("email")}
        type="email"
        autoComplete="username"
        inputMode="email"
        defaultValue={state.values?.email}
        error={e.email}
      />
      <PasswordField
        name="password"
        label={t("password")}
        autoComplete="current-password"
        error={e.password}
      />
      <SubmitButton pendingLabel={t("loggingIn")} className="w-full">
        {t("loginButton")}
      </SubmitButton>
      <p className="text-sm">
        <Link href="/glemt-passord" className="font-semibold text-primary">
          {t("forgotLink")}
        </Link>
      </p>
    </form>
  );
}
