"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormStatus } from "@/components/forms/error-summary";
import { TextAreaField, TextField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Turnstile } from "@/components/forms/turnstile";
import { initialFormState } from "@/lib/form-state";
import { contactAction } from "@/server/actions/public";

export function ContactForm({
  turnstileSiteKey,
  nonce,
}: {
  turnstileSiteKey: string;
  nonce?: string;
}) {
  const t = useTranslations("contact");
  const [state, action] = useActionState(contactAction, initialFormState);
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  const labels = {
    name: t("name"),
    email: t("email"),
    subject: t("subject"),
    message: t("message"),
  };

  if (state.status === "success") return <FormStatus state={state} />;

  return (
    <form action={action} className="space-y-5" noValidate>
      <FormStatus state={state} labels={labels} />
      <TextField
        name="name"
        label={labels.name}
        autoComplete="name"
        defaultValue={v.name}
        error={e.name}
      />
      <TextField
        name="email"
        label={labels.email}
        type="email"
        autoComplete="email"
        defaultValue={v.email}
        error={e.email}
      />
      <TextField
        name="subject"
        label={labels.subject}
        defaultValue={v.subject}
        error={e.subject}
        maxLength={200}
      />
      <TextAreaField
        name="message"
        label={labels.message}
        rows={7}
        defaultValue={v.message}
        error={e.message}
        maxLength={5000}
      />
      {/* Honeypot, hidden from people and assistive technology. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="website">Nettsted</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <Turnstile siteKey={turnstileSiteKey} nonce={nonce} />
      <SubmitButton pendingLabel={t("submit")}>{t("submit")}</SubmitButton>
    </form>
  );
}
