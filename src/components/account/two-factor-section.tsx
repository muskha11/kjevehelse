"use client";

import { useTranslations } from "next-intl";
import { toDataURL } from "qrcode";
import { useActionState, useEffect, useState } from "react";

import { PasswordField } from "@/components/auth/password-field";
import { FormStatus } from "@/components/forms/error-summary";
import { TextField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialFormState } from "@/lib/form-state";
import {
  confirmTwoFactorAction,
  disableTwoFactorAction,
  regenerateBackupCodesAction,
  startTwoFactorAction,
  type TwoFactorSetup,
} from "@/server/actions/account";

function secretFromUri(uri: string): string {
  try {
    return new URL(uri).searchParams.get("secret") ?? "";
  } catch {
    return "";
  }
}

function BackupCodes({ codes }: { codes: string[] }) {
  const t = useTranslations("account");
  return (
    <div className="rounded-lg border border-border bg-surface-sunken p-4">
      <h3 className="font-semibold">{t("backupCodesTitle")}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{t("backupCodesHint")}</p>
      <ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm" data-testid="backup-codes">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
    </div>
  );
}

function Setup() {
  const t = useTranslations("account");
  const [setup, start] = useActionState<TwoFactorSetup, FormData>(
    startTwoFactorAction,
    initialFormState,
  );
  const [confirm, confirmAction] = useActionState(confirmTwoFactorAction, initialFormState);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    if (setup.totpURI) void toDataURL(setup.totpURI, { margin: 1, width: 220 }).then(setQr);
  }, [setup.totpURI]);

  if (!setup.totpURI) {
    return (
      <form action={start} className="max-w-md space-y-4" noValidate>
        <p>{t("twoFactorPasswordPrompt")}</p>
        <FormStatus state={setup} />
        <PasswordField
          name="password"
          label={t("currentPassword")}
          autoComplete="current-password"
          error={setup.fieldErrors?.password}
        />
        <SubmitButton pendingLabel={t("twoFactorStart")}>{t("twoFactorStart")}</SubmitButton>
      </form>
    );
  }

  const secret = secretFromUri(setup.totpURI);
  return (
    <div className="space-y-6">
      <p className="max-w-prose">{t("twoFactorScan")}</p>
      <div className="flex flex-wrap items-start gap-6">
        {qr && (
          // eslint-disable-next-line @next/next/no-img-element -- data URL generated in the browser
          <img
            src={qr}
            alt={t("twoFactorQrAlt")}
            width={220}
            height={220}
            className="rounded-lg bg-white p-2"
          />
        )}
        <div>
          <p className="text-sm font-semibold">{t("twoFactorSecret")}</p>
          <code className="mt-1 block font-mono text-sm break-all" data-testid="totp-secret">
            {secret}
          </code>
        </div>
      </div>
      {setup.backupCodes && <BackupCodes codes={setup.backupCodes} />}
      <form action={confirmAction} className="max-w-xs space-y-4" noValidate>
        <FormStatus state={confirm} />
        <TextField
          name="code"
          label={t("twoFactorConfirm")}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          error={confirm.fieldErrors?.code}
          className="font-mono tracking-widest"
        />
        <SubmitButton pendingLabel={t("twoFactorActivate")}>{t("twoFactorActivate")}</SubmitButton>
      </form>
    </div>
  );
}

function Manage({ canDisable }: { canDisable: boolean }) {
  const t = useTranslations("account");
  const [codes, regenerate] = useActionState<TwoFactorSetup, FormData>(
    regenerateBackupCodesAction,
    initialFormState,
  );
  const [disabled, disable] = useActionState(disableTwoFactorAction, initialFormState);
  return (
    <div className="space-y-8">
      <p className="font-semibold text-tip-foreground">{t("twoFactorOn")}</p>
      <form action={regenerate} className="max-w-md space-y-4" noValidate>
        <h3 className="font-semibold">{t("regenerateCodes")}</h3>
        <FormStatus state={codes} />
        {codes.backupCodes && <BackupCodes codes={codes.backupCodes} />}
        <PasswordField
          name="password"
          label={t("currentPassword")}
          autoComplete="current-password"
          error={codes.fieldErrors?.password}
        />
        <SubmitButton variant="outline" pendingLabel={t("regenerateCodes")}>
          {t("regenerateCodes")}
        </SubmitButton>
      </form>
      {canDisable ? (
        <form action={disable} className="max-w-md space-y-4" noValidate>
          <h3 className="font-semibold">{t("twoFactorDisable")}</h3>
          <FormStatus state={disabled} />
          <PasswordField
            name="password"
            label={t("currentPassword")}
            autoComplete="current-password"
            error={disabled.fieldErrors?.password}
          />
          <SubmitButton variant="danger" pendingLabel={t("twoFactorDisable")}>
            {t("twoFactorDisable")}
          </SubmitButton>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">{t("twoFactorStaffLocked")}</p>
      )}
    </div>
  );
}

export function TwoFactorSection({
  enabled,
  canDisable,
}: {
  enabled: boolean;
  canDisable: boolean;
}) {
  const t = useTranslations("account");
  return (
    <section aria-labelledby="two-factor" className="space-y-4">
      <h2 id="two-factor" className="text-xl">
        {t("twoFactorTitle")}
      </h2>
      {enabled ? (
        <Manage canDisable={canDisable} />
      ) : (
        <>
          <p className="max-w-prose text-muted-foreground">{t("twoFactorOff")}</p>
          <Setup />
        </>
      )}
    </section>
  );
}
