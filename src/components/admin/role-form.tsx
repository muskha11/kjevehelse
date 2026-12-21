"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormStatus } from "@/components/forms/error-summary";
import { SelectField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialFormState } from "@/lib/form-state";
import { changeRoleAction } from "@/server/actions/admin-users";

export function RoleForm({ userId, role }: { userId: string; role: string }) {
  const t = useTranslations("admin.users");
  const tc = useTranslations("common");
  const [state, action] = useActionState(changeRoleAction, initialFormState);
  return (
    <form
      action={action}
      className="space-y-4"
      onSubmit={(e) => {
        if (!window.confirm(t("roleConfirm"))) e.preventDefault();
      }}
    >
      <FormStatus state={state} />
      <input type="hidden" name="userId" value={userId} />
      <SelectField
        name="role"
        label={t("role")}
        hint={t("roleHint")}
        defaultValue={role === "PENDING_PROFESSIONAL" ? "DENTIST" : role}
        options={(["DENTIST", "EDITOR", "ADMIN"] as const).map((r) => ({
          value: r,
          label: t(`roles.${r}`),
        }))}
      />
      <SubmitButton pendingLabel={tc("saving")}>{t("changeRole")}</SubmitButton>
    </form>
  );
}
