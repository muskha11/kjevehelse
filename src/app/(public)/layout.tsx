import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";

import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SkipLink } from "@/components/layout/skip-link";
import { Container } from "@/components/ui/container";
import { getCurrentUser, isStaff } from "@/server/auth/session";
import { getSettings } from "@/server/settings";

/** Reachable during maintenance so staff can still sign in. */
const AUTH_PATHS = ["/logg-inn", "/to-faktor", "/glemt-passord", "/tilbakestill-passord"];

export default async function PublicLayout({ children }: LayoutProps<"/">) {
  const [site, t, user, pathname] = await Promise.all([
    getSettings("site"),
    getTranslations(),
    getCurrentUser(),
    headers().then((h) => h.get("x-pathname") ?? "/"),
  ]);
  const closed =
    site.maintenanceMode &&
    !(user && isStaff(user)) &&
    !AUTH_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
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
        {closed ? (
          <Container className="py-24">
            <h1 className="text-3xl">{t("maintenance.title")}</h1>
            <p className="mt-4 max-w-prose text-lg">{site.maintenanceMessage}</p>
          </Container>
        ) : (
          children
        )}
      </main>
      <SiteFooter site={site} />
    </>
  );
}
