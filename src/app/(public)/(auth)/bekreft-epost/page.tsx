import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { ResendVerificationForm } from "@/components/auth/simple-forms";

import { AuthCard } from "../auth-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("checkEmailTitle") };
}

export default async function CheckEmailPage() {
  const t = await getTranslations("auth");
  return (
    <AuthCard
      title={t("checkEmailTitle")}
      footer={
        <Link href="/logg-inn" className="font-semibold text-primary">
          {t("backToLogin")}
        </Link>
      }
    >
      <p>{t("checkEmailBody")}</p>
      <h2 className="mt-8 mb-3 text-lg">{t("resendTitle")}</h2>
      <ResendVerificationForm />
    </AuthCard>
  );
}
