import { getTranslations } from "next-intl/server";

import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SkipLink } from "@/components/layout/skip-link";
import { getSettings } from "@/server/settings";

export default async function PublicLayout({ children }: LayoutProps<"/">) {
  const [site, t] = await Promise.all([getSettings("site"), getTranslations()]);
  return (
    <>
      <SkipLink label={t("a11y.skipToContent")} />
      <AnnouncementBar announcement={site.announcement} />
      <SiteHeader siteName={site.name} account={{ href: "/logg-inn", label: t("nav.login") }} />
      <main id="hovedinnhold" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>
      <SiteFooter site={site} />
    </>
  );
}
