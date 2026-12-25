import { ArrowRight, Search, ShieldCheck } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { ArticleCard } from "@/components/content/article-card";
import { TopicIcon } from "@/components/layout/topic-icon";
import { ProfessionalCard } from "@/components/professionals/professional-card";
import { JsonLd } from "@/components/seo/json-ld";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { env } from "@/env";
import { absoluteUrl, RSS_ALTERNATE } from "@/lib/seo";
import type { HomeSectionId } from "@/lib/settings";
import { QUICK_LINK_TOPICS, TOPICS } from "@/lib/topics";
import { getArticlesByIds, getLatestArticles } from "@/server/queries/articles";
import { getFaqTeaser } from "@/server/queries/faq";
import { getFeaturedProfessionals } from "@/server/queries/professionals";
import { getSettings } from "@/server/settings";

export const metadata: Metadata = { alternates: { canonical: "/", types: RSS_ALTERNATE } };

export default async function HomePage() {
  const [home, t, latest, faq] = await Promise.all([
    getSettings("homepage"),
    getTranslations(),
    getLatestArticles(6),
    getFaqTeaser(4),
  ]);
  const [featured, professionals] = await Promise.all([
    getArticlesByIds(home.featuredArticleIds),
    getFeaturedProfessionals(3, home.featuredProfessionalIds),
  ]);

  const sections: Record<HomeSectionId, React.ReactNode> = {
    quickLinks: (
      <section aria-labelledby="quick-links" className="py-12">
        <Container>
          <h2 id="quick-links" className="mb-6 text-2xl">
            {t("home.quickLinksTitle")}
          </h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {QUICK_LINK_TOPICS.map((slug) => {
              const topic = TOPICS.find((x) => x.slug === slug);
              return (
                <li key={slug}>
                  <Link
                    href={`/kunnskap/${slug}`}
                    className="flex h-full min-h-16 items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 font-semibold hyphens-auto text-foreground no-underline shadow-soft hover:border-primary hover:bg-primary-soft"
                  >
                    <TopicIcon name={topic?.icon} className="size-6 shrink-0 text-primary" />
                    {t(`topics.${slug}`)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Container>
      </section>
    ),
    whatIs: (
      <section aria-labelledby="what-is" className="py-12">
        <Container className="grid items-center gap-8 rounded-2xl bg-sand p-8 text-sand-foreground md:grid-cols-[1fr_auto] md:p-12">
          <div className="max-w-prose">
            <h2 id="what-is" className="text-2xl text-foreground">
              {home.whatIs.title}
            </h2>
            <p className="mt-4">{home.whatIs.body}</p>
          </div>
          <Button asChild variant="outline" size="lg">
            <Link href="/kunnskap/hva-er-tmd">
              {t("common.readMore")}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </Container>
      </section>
    ),
    featured:
      featured.length > 0 ? (
        <section aria-labelledby="featured" className="py-12">
          <Container>
            <h2 id="featured" className="mb-6 text-2xl">
              {t("home.featuredTitle")}
            </h2>
            <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {featured.map((a) => (
                <li key={a.id}>
                  <ArticleCard article={a} />
                </li>
              ))}
            </ul>
          </Container>
        </section>
      ) : null,
    latest: (
      <section aria-labelledby="latest" className="py-12">
        <Container>
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <h2 id="latest" className="text-2xl">
              {t("home.latestTitle")}
            </h2>
            <Link href="/artikler" className="font-semibold text-primary">
              {t("nav.articles")} →
            </Link>
          </div>
          {latest.length > 0 ? (
            <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {latest.map((a) => (
                <li key={a.id}>
                  <ArticleCard article={a} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
              {t("home.emptyArticles")}
            </p>
          )}
        </Container>
      </section>
    ),
    professionals:
      professionals.length > 0 ? (
        <section aria-labelledby="professionals" className="py-12">
          <Container>
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <h2 id="professionals" className="text-2xl">
                {t("home.professionalsTitle")}
              </h2>
              <Link href="/fagpersoner" className="font-semibold text-primary">
                {t("professionalsSection.cta")} →
              </Link>
            </div>
            <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {professionals.map((p) => (
                <li key={p.slug}>
                  <ProfessionalCard p={p} headingLevel={3} />
                </li>
              ))}
            </ul>
          </Container>
        </section>
      ) : null,
    faq:
      faq.length > 0 ? (
        <section aria-labelledby="faq-teaser" className="py-12">
          <Container className="max-w-4xl">
            <h2 id="faq-teaser" className="mb-6 text-2xl">
              {t("home.faqTitle")}
            </h2>
            <dl className="divide-y divide-border rounded-xl border border-border bg-surface">
              {faq.map((item) => (
                <div key={item.id} className="p-5">
                  <dt className="font-semibold">{item.question}</dt>
                  <dd className="mt-2 line-clamp-3 text-muted-foreground">{item.answerText}</dd>
                </div>
              ))}
            </dl>
            <Link href="/sporsmal-og-svar" className="mt-4 inline-block font-semibold text-primary">
              {t("home.faqCta")} →
            </Link>
          </Container>
        </section>
      ) : null,
    trust: (
      <section aria-labelledby="trust" className="py-12">
        <Container className="flex flex-col gap-6 rounded-2xl border border-border bg-surface p-8 shadow-soft md:flex-row md:items-center md:p-12">
          <ShieldCheck aria-hidden="true" className="size-12 shrink-0 text-primary" />
          <div className="flex-1">
            <h2 id="trust" className="text-2xl">
              {home.trust.title}
            </h2>
            <p className="mt-3 max-w-prose text-muted-foreground">{home.trust.body}</p>
          </div>
          <Button asChild variant="secondary">
            <Link href={home.trust.ctaHref as Route}>{home.trust.ctaLabel}</Link>
          </Button>
        </Container>
      </section>
    ),
    cta: (
      <section aria-labelledby="cta" className="py-12">
        <Container className="rounded-2xl bg-primary p-8 text-primary-foreground md:p-12">
          <h2 id="cta" className="text-2xl">
            {home.cta.title}
          </h2>
          <p className="mt-3 max-w-prose opacity-95">{home.cta.body}</p>
          <Link
            href={home.cta.buttonHref as Route}
            className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-lg bg-primary-foreground px-6 font-semibold text-primary no-underline hover:opacity-90"
          >
            {home.cta.buttonLabel}
            <ArrowRight aria-hidden="true" className="size-5" />
          </Link>
        </Container>
      </section>
    ),
  };

  const site = await getSettings("site");
  const description = site.seoDefaultDescription || t("site.description");
  const organisationId = absoluteUrl(env.APP_URL, "/#organisasjon");
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebSite",
              name: site.name,
              url: env.APP_URL,
              description,
              inLanguage: "nb-NO",
              publisher: { "@id": organisationId },
              potentialAction: {
                "@type": "SearchAction",
                target: {
                  "@type": "EntryPoint",
                  urlTemplate: absoluteUrl(env.APP_URL, "/sok?q={search_term_string}"),
                },
                "query-input": "required name=search_term_string",
              },
            },
            {
              "@type": "Organization",
              "@id": organisationId,
              name: site.name,
              description,
              url: env.APP_URL,
              email: site.contactEmail,
              ...(site.socialLinks.length > 0 && { sameAs: site.socialLinks.map((l) => l.url) }),
              logo: absoluteUrl(env.APP_URL, "/icon.svg"),
            },
          ],
        }}
      />
      <section className="border-b border-border bg-gradient-to-b from-primary-soft/60 to-background py-16 md:py-24">
        <Container className="max-w-4xl text-center">
          <h1 className="text-3xl md:text-4xl">{home.hero.title}</h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">{home.hero.lead}</p>
          <form
            action="/sok"
            method="get"
            role="search"
            className="mx-auto mt-8 flex max-w-xl gap-2"
          >
            <label htmlFor="hero-search" className="sr-only">
              {t("home.heroSearchLabel")}
            </label>
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
              />
              <input
                id="hero-search"
                name="q"
                type="search"
                placeholder={t("nav.searchPlaceholder")}
                className="h-14 w-full rounded-xl border border-input bg-surface pr-4 pl-12 text-base shadow-soft placeholder:text-muted-foreground focus-visible:border-ring"
              />
            </div>
            <Button type="submit" size="lg" className="h-14">
              {t("nav.search")}
            </Button>
          </form>
          <p className="mt-6">
            <Link href={home.hero.ctaHref as Route} className="font-semibold text-primary">
              {home.hero.ctaLabel} →
            </Link>
          </p>
        </Container>
      </section>
      {home.sections
        .filter((s) => s.visible)
        .map((s) => (
          <div key={s.id}>{sections[s.id]}</div>
        ))}
    </>
  );
}
