"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormStatus } from "@/components/forms/error-summary";
import { TextField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialFormState } from "@/lib/form-state";
import { deleteAccountAction, deleteUserAction } from "@/server/actions/gdpr";

/** Password and typed confirmation. With `userId`, an administrator deletes that account. */
export function DeleteAccountForm({ userId }: { userId?: string }) {
  const t = useTranslations("account.delete");
  const [state, action] = useActionState(
    userId ? deleteUserAction : deleteAccountAction,
    initialFormState,
  );
  const e = state.fieldErrors ?? {};
  const passwordLabel = userId ? t("ownPassword") : t("password");
  return (
    <form action={action} className="max-w-md space-y-4" noValidate>
      <FormStatus state={state} labels={{ password: passwordLabel, confirm: t("confirm") }} />
      {userId && <input type="hidden" name="userId" value={userId} />}
      <TextField
        name="password"
        idPrefix="delete"
        type="password"
        autoComplete="current-password"
        label={passwordLabel}
        error={e.password}
      />
      <TextField
        name="confirm"
        idPrefix="delete"
        autoComplete="off"
        label={t("confirm")}
        error={e.confirm}
      />
      <SubmitButton variant="danger" pendingLabel={t("pending")}>
        {t("submit")}
      </SubmitButton>
    </form>
  );
}
