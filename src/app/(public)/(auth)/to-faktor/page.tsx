import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { TwoFactorForm } from "@/components/auth/two-factor-form";
import { nextPathSchema } from "@/lib/validation/auth";

import { AuthCard } from "../auth-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("twoFactorTitle") };
}

export default async function TwoFactorPage({ searchParams }: PageProps<"/to-faktor">) {
  const sp = await searchParams;
  const next = nextPathSchema.parse(typeof sp.neste === "string" ? sp.neste : undefined);
  const t = await getTranslations("auth");
  return (
    <AuthCard
      title={t("twoFactorTitle")}
      footer={
        <Link href="/logg-inn" className="font-semibold text-primary">
          {t("backToLogin")}
        </Link>
      }
    >
      <TwoFactorForm next={next} />
    </AuthCard>
  );
}
