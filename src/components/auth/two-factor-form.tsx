"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";

import { FormStatus } from "@/components/forms/error-summary";
import { TextField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialFormState } from "@/lib/form-state";
import { twoFactorAction } from "@/server/actions/auth";

export function TwoFactorForm({ next }: { next?: string }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState(twoFactorAction, initialFormState);
  const [method, setMethod] = useState<"totp" | "backup">("totp");
  return (
    <form action={action} className="space-y-5" noValidate>
      <p className="text-muted-foreground">
        {method === "totp" ? t("twoFactorLead") : t("twoFactorBackupLead")}
      </p>
      <FormStatus state={state} />
      <input type="hidden" name="next" value={next ?? ""} />
      <input type="hidden" name="method" value={method} />
      <TextField
        key={method}
        name="code"
        label={method === "totp" ? t("twoFactorCode") : t("twoFactorBackupCode")}
        autoComplete="one-time-code"
        inputMode={method === "totp" ? "numeric" : "text"}
        maxLength={method === "totp" ? 6 : 11}
        autoFocus
        error={state.fieldErrors?.code}
        className="font-mono text-lg tracking-widest"
      />
      <SubmitButton pendingLabel={t("verifying")} className="w-full">
        {t("verifyButton")}
      </SubmitButton>
      <button
        type="button"
        className="text-sm font-semibold text-primary underline"
        onClick={() => setMethod((m) => (m === "totp" ? "backup" : "totp"))}
      >
        {method === "totp" ? t("useBackupCode") : t("useAuthenticator")}
      </button>
    </form>
  );
}
