import { getTranslations } from "next-intl/server";

import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SkipLink } from "@/components/layout/skip-link";
import { getCurrentUser, isStaff } from "@/server/auth/session";
import { getSettings } from "@/server/settings";

export default async function PublicLayout({ children }: LayoutProps<"/">) {
  const [site, t, user] = await Promise.all([
    getSettings("site"),
    getTranslations(),
    getCurrentUser(),
  ]);
  const account = user
    ? {
        href: isStaff(user) ? ("/admin" as const) : ("/dashboard" as const),
        label: t("nav.dashboard"),
      }
    : { href: "/logg-inn" as const, label: t("nav.login") };
  return (
    <>
      <SkipLink label={t("a11y.skipToContent")} />
      <AnnouncementBar announcement={site.announcement} />
      <SiteHeader siteName={site.name} account={account} />
      <main id="hovedinnhold" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>
      <SiteFooter site={site} />
    </>
  );
}
