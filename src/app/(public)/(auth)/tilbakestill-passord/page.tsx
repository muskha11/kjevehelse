import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { ResetPasswordForm } from "@/components/auth/simple-forms";

import { AuthCard } from "../auth-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("resetTitle") };
}

export default async function ResetPasswordPage({
  searchParams,
}: PageProps<"/tilbakestill-passord">) {
  const sp = await searchParams;
  const t = await getTranslations("auth");
  const token = typeof sp.token === "string" && !sp.error ? sp.token : null;
  return (
    <AuthCard
      title={t("resetTitle")}
      footer={
        <Link href="/glemt-passord" className="font-semibold text-primary">
          {t("forgotTitle")}
        </Link>
      }
    >
      {token ? (
        <ResetPasswordForm token={token} />
      ) : (
        <p role="alert" className="rounded-lg bg-danger p-4 text-danger-foreground">
          {t("resetInvalid")}
        </p>
      )}
    </AuthCard>
  );
}
