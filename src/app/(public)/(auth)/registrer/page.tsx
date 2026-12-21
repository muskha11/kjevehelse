import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { RegisterForm } from "@/components/auth/register-form";
import { env } from "@/env";
import { getSettings } from "@/server/settings";

import { AuthCard } from "../auth-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("registerTitle") };
}

export default async function RegisterPage() {
  const [t, site, uploads, nonce] = await Promise.all([
    getTranslations("auth"),
    getSettings("site"),
    getSettings("uploads"),
    headers().then((h) => h.get("x-nonce") ?? undefined),
  ]);
  return (
    <AuthCard
      title={t("registerTitle")}
      lead={t("registerLead")}
      footer={
        <p>
          {t("haveAccount")}{" "}
          <Link href="/logg-inn" className="font-semibold text-primary">
            {t("loginButton")}
          </Link>
        </p>
      }
    >
      {site.registrationOpen ? (
        <RegisterForm
          turnstileSiteKey={env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
          nonce={nonce}
          documentMaxMb={uploads.documentMaxMb}
        />
      ) : (
        <p role="status" className="rounded-lg bg-warning p-4 text-warning-foreground">
          {t("registrationClosed")}
        </p>
      )}
    </AuthCard>
  );
}
