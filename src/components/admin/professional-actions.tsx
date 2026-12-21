"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { toast } from "sonner";

import { FormStatus } from "@/components/forms/error-summary";
import { TextAreaField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { type FormState, initialFormState } from "@/lib/form-state";
import {
  approveProfessionalAction,
  reactivateUserAction,
  rejectProfessionalAction,
  suspendUserAction,
} from "@/server/actions/admin-professionals";

type Action = (prev: FormState, data: FormData) => Promise<FormState>;

/**
 * A successful action changes the user's status, so the server re-renders this panel with a
 * different set of forms and the submitting form unmounts. Confirm success with a toast,
 * which lives outside the panel; errors stay inline in the form.
 */
function useActionWithToast(action: Action) {
  const t = useTranslations();
  return useActionState(async (prev: FormState, data: FormData) => {
    const result = await action(prev, data);
    if (result.status === "success" && result.message) toast.success(t(result.message as never));
    return result;
  }, initialFormState);
}

function SimpleAction({
  userId,
  action,
  label,
  variant,
}: {
  userId: string;
  action: Action;
  label: string;
  variant?: "primary" | "outline";
}) {
  const [state, run] = useActionWithToast(action);
  return (
    <form action={run} className="space-y-3">
      <FormStatus state={state} />
      <input type="hidden" name="userId" value={userId} />
      <SubmitButton variant={variant} pendingLabel={label}>
        {label}
      </SubmitButton>
    </form>
  );
}

function ReasonAction({
  userId,
  action,
  label,
  reasonLabel,
}: {
  userId: string;
  action: Action;
  label: string;
  reasonLabel: string;
}) {
  const [state, run] = useActionWithToast(action);
  return (
    <form action={run} className="space-y-3">
      <FormStatus state={state} />
      <input type="hidden" name="userId" value={userId} />
      <TextAreaField name="reason" label={reasonLabel} rows={3} error={state.fieldErrors?.reason} />
      <SubmitButton variant="danger" pendingLabel={label}>
        {label}
      </SubmitButton>
    </form>
  );
}

export function ProfessionalActions({
  userId,
  status,
  emailVerified,
}: {
  userId: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
  emailVerified: boolean;
}) {
  const t = useTranslations("admin.professionals");
  return (
    <div className="space-y-8">
      {status === "PENDING" && (
        <>
          {emailVerified ? (
            <SimpleAction userId={userId} action={approveProfessionalAction} label={t("approve")} />
          ) : (
            <p className="rounded-lg bg-warning p-3 text-sm text-warning-foreground">
              {t("notVerifiedYet")}
            </p>
          )}
          <ReasonAction
            userId={userId}
            action={rejectProfessionalAction}
            label={t("reject")}
            reasonLabel={t("rejectReason")}
          />
        </>
      )}
      {status === "APPROVED" && (
        <ReasonAction
          userId={userId}
          action={suspendUserAction}
          label={t("suspend")}
          reasonLabel={t("suspendReason")}
        />
      )}
      {(status === "SUSPENDED" || status === "REJECTED") && (
        <SimpleAction
          userId={userId}
          action={reactivateUserAction}
          label={t("reactivate")}
          variant="outline"
        />
      )}
    </div>
  );
}
