"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormStatus } from "@/components/forms/error-summary";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialFormState } from "@/lib/form-state";
import { revokeOtherSessionsAction, revokeSessionAction } from "@/server/actions/account";

export type SessionRow = {
  id: string;
  device: string;
  signedIn: string;
  lastActive: string;
  current: boolean;
};

function RevokeButton({ id }: { id: string }) {
  const t = useTranslations("account");
  const [state, action] = useActionState(revokeSessionAction, initialFormState);
  if (state.status === "success")
    return <span className="text-sm text-muted-foreground">{t("sessionRevoked")}</span>;
  return (
    <form action={action}>
      <input type="hidden" name="sessionId" value={id} />
      <SubmitButton size="sm" variant="outline" pendingLabel={t("revoke")}>
        {t("revoke")}
      </SubmitButton>
    </form>
  );
}

export function SessionsSection({ sessions }: { sessions: SessionRow[] }) {
  const t = useTranslations("account");
  const [state, action] = useActionState(revokeOtherSessionsAction, initialFormState);
  return (
    <section aria-labelledby="sessions" className="space-y-4">
      <h2 id="sessions" className="text-xl">
        {t("sessionsTitle")}
      </h2>
      <p className="text-muted-foreground">{t("sessionsLead")}</p>
      <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
        {sessions.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-medium">
                {s.device}
                {s.current && (
                  <span className="ml-2 rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary-soft-foreground">
                    {t("thisDevice")}
                  </span>
                )}
              </p>
              <p className="text-sm text-muted-foreground">
                {t("signedIn", { date: s.signedIn })} · {t("lastActive", { date: s.lastActive })}
              </p>
            </div>
            {!s.current && <RevokeButton id={s.id} />}
          </li>
        ))}
      </ul>
      <form action={action} className="space-y-3">
        <FormStatus state={state} />
        <SubmitButton variant="outline" pendingLabel={t("revokeOthers")}>
          {t("revokeOthers")}
        </SubmitButton>
      </form>
    </section>
  );
}
