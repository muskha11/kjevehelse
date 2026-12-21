import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AppShell } from "@/components/app/app-shell";
import { requireUser, isStaff } from "@/server/auth/session";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const user = await requireUser("/dashboard");
  const t = await getTranslations("dashboard");
  const nav = [
    { href: "/dashboard", label: t("nav.overview"), exact: true },
    { href: "/dashboard/konto", label: t("nav.account") },
    ...(isStaff(user) ? [{ href: "/admin", label: t("nav.admin") }] : []),
  ];
  return (
    <AppShell title={t("title")} user={user} nav={nav}>
      {children}
    </AppShell>
  );
}
