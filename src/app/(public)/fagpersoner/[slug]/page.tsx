import { BadgeCheck, CalendarCheck, ExternalLink, MapPin } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { ArticleCard } from "@/components/content/article-card";
import { Breadcrumbs } from "@/components/content/breadcrumbs";
import { Avatar } from "@/components/professionals/avatar";
import { RichText } from "@/components/rich-text/rich-text";
import { JsonLd } from "@/components/seo/json-ld";
import { Container } from "@/components/ui/container";
import { env } from "@/env";
import { absoluteUrl, pageMetadata } from "@/lib/seo";
import { recordView } from "@/server/analytics";
import { getProfessional } from "@/server/queries/professionals";
import { redirectOrNotFound } from "@/server/redirects";

export async function generateMetadata({
  params,
}: PageProps<"/fagpersoner/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProfessional(slug);
  if (!p) return {};
  const t = await getTranslations("professions");
  const role = p.title ?? t(p.profession);
  return pageMetadata({
    title: `${p.name} – ${role}`,
    description: [role, p.workplace, p.city].filter(Boolean).join(", "),
    path: `/fagpersoner/${slug}`,
  });
}

const HPR_REGISTER =
  "https://www.helsedirektoratet.no/tema/autorisasjon-og-spesialistutdanning/helsepersonellregisteret-hpr";

export default async function ProfessionalPage({ params }: PageProps<"/fagpersoner/[slug]">) {
  const { slug } = await params;
  const p = await getProfessional(slug);
  if (!p) return redirectOrNotFound();
  const [t] = await Promise.all([getTranslations(), recordView(`/fagpersoner/${slug}`)]);
  const role = p.title ?? t(`professions.${p.profession}`);

  const facts: [string, React.ReactNode][] = [];
  if (p.hprNumber)
    facts.push([
      t("directory.hpr"),
      <>
        {p.hprNumber}{" "}
        <a href={HPR_REGISTER} rel="noopener noreferrer" className="ml-1 text-sm">
          {t("directory.hprCheck")}
        </a>
      </>,
    ]);
  if (p.workplace) facts.push([t("directory.workplace"), p.workplace]);
  if (p.clinicName || p.clinicAddress)
    facts.push([t("directory.clinic"), [p.clinicName, p.clinicAddress].filter(Boolean).join(", ")]);
  if (p.yearsExperience)
    facts.push([t("directory.experience", { years: p.yearsExperience }), null]);
  if (p.education) facts.push([t("directory.education"), p.education]);
  if (p.languages.length) facts.push([t("directory.languages"), p.languages.join(", ")]);

  return (
    <Container className="max-w-5xl py-10">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Person",
          name: p.name,
          jobTitle: role,
          url: absoluteUrl(env.APP_URL, `/fagpersoner/${slug}`),
          ...(p.workplace && { worksFor: { "@type": "Organization", name: p.workplace } }),
          ...(p.city && {
            address: { "@type": "PostalAddress", addressLocality: p.city, addressCountry: "NO" },
          }),
          ...(p.specialties.length && { knowsAbout: p.specialties }),
          ...(p.website && { sameAs: [p.website, ...p.links.map((l) => l.url)] }),
        }}
      />
      <Breadcrumbs
        items={[
          { name: t("directory.title"), href: "/fagpersoner" },
          { name: p.name, href: `/fagpersoner/${slug}` },
        ]}
      />
      <header className="mb-10 flex flex-col gap-6 sm:flex-row sm:items-center">
        <Avatar name={p.name} photo={p.photo} className="size-32 shrink-0 text-4xl" />
        <div>
          <h1 className="text-3xl md:text-4xl">{p.name}</h1>
          <p className="mt-2 text-xl text-muted-foreground">{role}</p>
          {p.city && (
            <p className="mt-2 flex items-center gap-1 text-muted-foreground">
              <MapPin aria-hidden="true" className="size-4" />
              {p.city}
            </p>
          )}
          <p className="mt-3 inline-flex items-center gap-1 rounded-full bg-tip px-3 py-1 text-sm font-semibold text-tip-foreground">
            <BadgeCheck aria-hidden="true" className="size-4" />
            {t("directory.verified")}
          </p>
        </div>
      </header>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          {p.bio && <RichText doc={p.bio} />}
          {p.specialties.length > 0 && (
            <section aria-labelledby="specialties" className="mt-8">
              <h2 id="specialties" className="mb-3 text-xl">
                {t("directory.specialties")}
              </h2>
              <ul className="flex flex-wrap gap-2">
                {p.specialties.map((s) => (
                  <li
                    key={s}
                    className="rounded-full bg-primary-soft px-3 py-1 text-sm font-semibold text-primary-soft-foreground"
                  >
                    {s}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <aside className="space-y-6">
          {facts.length > 0 && (
            <dl className="space-y-3 rounded-xl border border-border bg-surface p-5">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm font-semibold">{label}</dt>
                  {value && <dd className="text-muted-foreground">{value}</dd>}
                </div>
              ))}
            </dl>
          )}
          {(p.bookingUrl || p.website || p.links.length > 0) && (
            <ul className="space-y-2">
              {p.bookingUrl && (
                <li>
                  <a
                    href={p.bookingUrl}
                    rel="noopener noreferrer nofollow"
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 font-semibold text-primary-foreground no-underline"
                  >
                    <CalendarCheck aria-hidden="true" className="size-5" />
                    {t("directory.booking")}
                    <span className="sr-only">{t("a11y.externalLink")}</span>
                  </a>
                </li>
              )}
              {[
                ...(p.website ? [{ label: t("directory.website"), url: p.website }] : []),
                ...p.links,
              ].map((l) => (
                <li key={l.url}>
                  <a
                    href={l.url}
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1"
                  >
                    {l.label}
                    <ExternalLink aria-hidden="true" className="size-4" />
                    <span className="sr-only">{t("a11y.externalLink")}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>

      <section aria-labelledby="articles-by" className="mt-14 border-t border-border pt-10">
        <h2 id="articles-by" className="mb-6 text-2xl">
          {t("directory.articlesBy", { name: p.name })}
        </h2>
        {p.articles.length === 0 ? (
          <p className="text-muted-foreground">{t("directory.noArticles", { name: p.name })}</p>
        ) : (
          <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {p.articles.map((a) => (
              <li key={a.id}>
                <ArticleCard article={a} />
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="mt-10 text-sm text-muted-foreground">{t("directory.notice")}</p>
    </Container>
  );
}
