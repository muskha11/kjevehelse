import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AppShell } from "@/components/app/app-shell";
import { requireUser, isStaff } from "@/server/auth/session";
import { can } from "@/server/policy";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const user = await requireUser("/dashboard");
  const t = await getTranslations("dashboard");
  const nav = [
    { href: "/dashboard", label: t("nav.overview"), exact: true },
    ...(can(user, { action: "article:create" })
      ? [
          { href: "/dashboard/artikler", label: t("nav.articles") },
          { href: "/dashboard/profil", label: t("nav.profile") },
          { href: "/dashboard/media", label: t("nav.media") },
        ]
      : []),
    { href: "/dashboard/konto", label: t("nav.account") },
    ...(isStaff(user) ? [{ href: "/admin", label: t("nav.admin") }] : []),
  ];
  return (
    <AppShell title={t("title")} user={user} nav={nav}>
      {children}
    </AppShell>
  );
}
