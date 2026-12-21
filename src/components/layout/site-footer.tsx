import type { Route } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import type { SiteSettings } from "@/lib/settings";
import { dynamicRoute, route } from "@/lib/route";
import { TOPICS } from "@/lib/topics";

import { ExternalLink } from "../content/external-link";

const linkClass =
  "text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline";

export async function SiteFooter({ site }: { site: SiteSettings }) {
  const t = await getTranslations();
  const year = new Date().getFullYear();

  const patientLinks: { href: Route; label: string }[] = [
    { href: "/kunnskap", label: t("nav.knowledge") },
    ...TOPICS.slice(0, 5).map((topic) => ({
      href: `/kunnskap/${topic.slug}` as Route,
      label: t(`topics.${topic.slug}`),
    })),
    { href: "/artikler", label: t("nav.articles") },
    { href: "/sporsmal-og-svar", label: t("nav.faq") },
  ];
  const proLinks: { href: Route; label: string }[] = [
    { href: route("/for-fagpersoner"), label: t("nav.forProfessionals") },
    { href: "/registrer", label: t("footer.register") },
    { href: "/logg-inn", label: t("nav.login") },
    { href: route("/vilkar-for-forfattere"), label: t("footer.authorTerms") },
    { href: route("/redaksjonell-praksis"), label: t("footer.editorialPolicy") },
  ];
  const aboutLinks: { href: Route; label: string }[] = [
    { href: route("/om-oss"), label: t("nav.about") },
    { href: "/kontakt", label: t("nav.contact") },
    { href: route("/personvern"), label: t("footer.privacy") },
    { href: route("/informasjonskapsler"), label: t("footer.cookies") },
    { href: route("/tilgjengelighet"), label: t("footer.accessibility") },
    { href: route("/ansvarsfraskrivelse"), label: t("footer.disclaimer") },
    // Extra links an administrator added under Innstillinger.
    ...site.footerLinks.map((l) => ({ href: dynamicRoute(l.href), label: l.label })),
  ];

  const columns = [
    { title: t("footer.columnPatients"), links: patientLinks },
    { title: t("footer.columnProfessionals"), links: proLinks },
    { title: t("footer.columnAbout"), links: aboutLinks },
  ];

  return (
    <footer role="contentinfo" className="mt-24 border-t border-border bg-surface-sunken">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-4 lg:px-8">
        <div className="space-y-4">
          <p className="text-lg font-bold">{site.name}</p>
          <p className="text-sm text-muted-foreground">{t("footer.about")}</p>
          <p className="text-sm font-medium">{t("footer.emergency")}</p>
        </div>
        <nav aria-label={t("a11y.footerNav")} className="contents">
          {columns.map((col) => (
            <div key={col.title}>
              <h2 className="mb-3 text-sm font-semibold tracking-wide uppercase">{col.title}</h2>
              <ul className="space-y-2">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className={linkClass}>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-muted-foreground sm:px-6 lg:px-8">
          <p>{t("footer.copyright", { year, siteName: site.name })}</p>
          <ul className="flex flex-wrap gap-4">
            {site.socialLinks.map((s) => (
              <li key={s.url}>
                <ExternalLink href={s.url} className={linkClass}>
                  {s.label}
                </ExternalLink>
              </li>
            ))}
            <li>
              <a href="/rss.xml" className={linkClass}>
                {t("footer.rss")}
              </a>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
