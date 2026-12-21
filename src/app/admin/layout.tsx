import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AppShell } from "@/components/app/app-shell";
import { requireStaff } from "@/server/auth/session";
import { can } from "@/server/policy";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireStaff();
  const t = await getTranslations("admin");
  const allowed = (action: Parameters<typeof can>[1]) => can(user, action);
  const nav = [
    { href: "/admin", label: t("nav.overview"), exact: true },
    ...(
      [
        ["/admin/artikler", "articles", { action: "article:review" }],
        ["/admin/fagpersoner", "professionals", { action: "profile:approve" }],
        ["/admin/forside", "homepage", { action: "content:manage" }],
        ["/admin/sider", "pages", { action: "content:manage" }],
        ["/admin/faq", "faq", { action: "content:manage" }],
        ["/admin/kategorier", "taxonomy", { action: "content:manage" }],
        ["/dashboard/media?visning=alle", "media", { action: "media:manageAll" }],
        ["/admin/meldinger", "messages", { action: "contact:read" }],
        ["/admin/brukere", "users", { action: "user:manage" }],
        ["/admin/viderekoblinger", "redirects", { action: "redirects:manage" }],
        ["/admin/spamfilter", "spam", { action: "settings:manage" }],
        ["/admin/innstillinger", "settings", { action: "settings:manage" }],
        ["/admin/logg", "audit", { action: "audit:read" }],
      ] as const
    )
      .filter(([, , action]) => allowed(action))
      .map(([href, key]) => ({ href, label: t(`nav.${key}`) })),
  ];
  return (
    <AppShell title={t("title")} user={user} nav={nav}>
      {children}
    </AppShell>
  );
}
