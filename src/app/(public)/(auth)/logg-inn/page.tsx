import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { LoginForm } from "@/components/auth/login-form";
import { dynamicRoute } from "@/lib/route";
import { nextPathSchema } from "@/lib/validation/auth";
import { getCurrentUser, isStaff } from "@/server/auth/session";

import { AuthCard, Notice } from "../auth-card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("loginTitle") };
}

export default async function LoginPage({ searchParams }: PageProps<"/logg-inn">) {
  const sp = await searchParams;
  const next = nextPathSchema.parse(typeof sp.neste === "string" ? sp.neste : undefined);
  const user = await getCurrentUser();
  // `next` passed nextPathSchema (same-site path only).
  if (user) redirect(next ? dynamicRoute(next) : isStaff(user) ? "/admin" : "/dashboard");

  const t = await getTranslations("auth");
  const notice =
    "verifisert" in sp
      ? t("verifiedNotice")
      : "nytt-passord" in sp
        ? t("resetDoneNotice")
        : "utlogget" in sp
          ? t("loggedOutNotice")
          : null;

  return (
    <AuthCard
      title={t("loginTitle")}
      lead={t("loginLead")}
      footer={
        <p>
          {t("noAccount")}{" "}
          <Link href="/registrer" className="font-semibold text-primary">
            {t("registerLink")}
          </Link>
        </p>
      }
    >
      {notice && <Notice>{notice}</Notice>}
      <LoginForm next={next} />
    </AuthCard>
  );
}
