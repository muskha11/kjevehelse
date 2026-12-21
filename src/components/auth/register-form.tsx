"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";

import { FormStatus } from "@/components/forms/error-summary";
import { CheckboxField, SelectField, TextField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Turnstile } from "@/components/forms/turnstile";
import { Label } from "@/components/ui/label";
import { initialFormState } from "@/lib/form-state";
import { PROFESSIONS } from "@/lib/professions";
import { registerAction } from "@/server/actions/auth";

import { PasswordField } from "./password-field";

export function RegisterForm({
  turnstileSiteKey,
  nonce,
  documentMaxMb,
}: {
  turnstileSiteKey: string;
  nonce?: string;
  documentMaxMb: number;
}) {
  const t = useTranslations();
  const [state, action] = useActionState(registerAction, initialFormState);
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  const [profession, setProfession] = useState(v.profession ?? "");

  const labels: Record<string, string> = {
    name: t("auth.name"),
    email: t("auth.email"),
    password: t("auth.password"),
    passwordConfirm: t("auth.passwordConfirm"),
    profession: t("auth.profession"),
    professionOther: t("auth.professionOther"),
    hprNumber: t("auth.hprNumber"),
    workplace: t("auth.workplace"),
    city: t("auth.city"),
    document: t("auth.document"),
    terms: t("validation.termsRequired"),
  };

  return (
    <form action={action} className="space-y-8" noValidate>
      <FormStatus state={state} labels={labels} />

      <fieldset className="space-y-5">
        <legend className="mb-2 text-lg font-semibold">{t("auth.sectionAccount")}</legend>
        <TextField
          name="name"
          label={labels.name!}
          autoComplete="name"
          defaultValue={v.name}
          error={e.name}
        />
        <TextField
          name="email"
          label={labels.email!}
          type="email"
          autoComplete="email"
          inputMode="email"
          defaultValue={v.email}
          error={e.email}
        />
        <PasswordField
          name="password"
          label={labels.password!}
          hint={t("auth.passwordHint")}
          autoComplete="new-password"
          error={e.password}
        />
        <PasswordField
          name="passwordConfirm"
          label={labels.passwordConfirm!}
          autoComplete="new-password"
          error={e.passwordConfirm}
        />
      </fieldset>

      <fieldset className="space-y-5">
        <legend className="mb-2 text-lg font-semibold">{t("auth.sectionProfessional")}</legend>
        <SelectField
          name="profession"
          label={labels.profession!}
          value={profession}
          onChange={(ev) => setProfession(ev.target.value)}
          error={e.profession}
          options={[
            { value: "", label: t("auth.professionChoose") },
            ...PROFESSIONS.map((p) => ({ value: p, label: t(`professions.${p}`) })),
          ]}
        />
        {profession === "ANNET" && (
          <TextField
            name="professionOther"
            label={labels.professionOther!}
            defaultValue={v.professionOther}
            error={e.professionOther}
          />
        )}
        <TextField
          name="hprNumber"
          label={labels.hprNumber!}
          hint={t("auth.hprHint")}
          inputMode="numeric"
          optional
          defaultValue={v.hprNumber}
          error={e.hprNumber}
        />
        <TextField
          name="authorization"
          label={t("auth.authorization")}
          hint={t("auth.authorizationHint")}
          optional
          defaultValue={v.authorization}
          error={e.authorization}
        />
        <TextField
          name="workplace"
          label={labels.workplace!}
          autoComplete="organization"
          defaultValue={v.workplace}
          error={e.workplace}
        />
        <TextField
          name="city"
          label={labels.city!}
          autoComplete="address-level2"
          defaultValue={v.city}
          error={e.city}
        />
        <div>
          <Label htmlFor="document">
            {labels.document}{" "}
            <span className="font-normal text-muted-foreground">({t("common.optional")})</span>
          </Label>
          <input
            id="document"
            name="document"
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            aria-describedby={e.document ? "document-hint document-error" : "document-hint"}
            aria-invalid={e.document ? true : undefined}
            className="block w-full text-sm file:mr-4 file:min-h-11 file:rounded-lg file:border-0 file:bg-secondary file:px-4 file:font-semibold file:text-secondary-foreground"
          />
          <p id="document-hint" className="mt-1.5 text-sm text-muted-foreground">
            {t("auth.documentHint", { maxMb: documentMaxMb })}
          </p>
          {e.document && (
            <p id="document-error" className="mt-1.5 text-sm font-medium text-danger-foreground">
              {t(e.document as never)}
            </p>
          )}
        </div>
      </fieldset>

      <CheckboxField
        name="terms"
        error={e.terms}
        label={t.rich("auth.termsLabel", {
          terms: (chunks) => (
            <Link
              href="/vilkar-for-forfattere"
              className="font-semibold text-primary underline"
              target="_blank"
            >
              {chunks}
            </Link>
          ),
          privacy: (chunks) => (
            <Link
              href="/personvern"
              className="font-semibold text-primary underline"
              target="_blank"
            >
              {chunks}
            </Link>
          ),
        })}
      />

      <Turnstile siteKey={turnstileSiteKey} nonce={nonce} />

      <SubmitButton pendingLabel={t("auth.registering")} size="lg" className="w-full">
        {t("auth.registerButton")}
      </SubmitButton>
    </form>
  );
}
