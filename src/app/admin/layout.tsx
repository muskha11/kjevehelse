import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AppShell } from "@/components/app/app-shell";
import { requireStaff } from "@/server/auth/session";
import { can } from "@/server/policy";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireStaff();
  const t = await getTranslations("admin");
  const nav = [
    { href: "/admin", label: t("nav.overview"), exact: true },
    ...(can(user, { action: "profile:approve" })
      ? [{ href: "/admin/fagpersoner", label: t("nav.professionals") }]
      : []),
  ];
  return (
    <AppShell title={t("title")} user={user} nav={nav}>
      {children}
    </AppShell>
  );
}
