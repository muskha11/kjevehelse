import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Breadcrumbs } from "@/components/content/breadcrumbs";
import { HealthDisclaimer } from "@/components/content/health-disclaimer";
import { RichText } from "@/components/rich-text/rich-text";
import { JsonLd } from "@/components/seo/json-ld";
import { Container } from "@/components/ui/container";
import { pageMetadata } from "@/lib/seo";
import { recordView } from "@/server/analytics";
import { getFaq } from "@/server/queries/faq";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("faqPage");
  return pageMetadata({ title: t("title"), description: t("lead"), path: "/sporsmal-og-svar" });
}

export default async function FaqPage() {
  const [t, sections] = await Promise.all([getTranslations("faqPage"), getFaq()]);
  await recordView("/sporsmal-og-svar");
  const all = sections.flatMap((s) => s.items);
  return (
    <Container className="max-w-4xl py-10">
      {all.length > 0 && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: all.map((i) => ({
              "@type": "Question",
              name: i.question,
              acceptedAnswer: { "@type": "Answer", text: i.answerText },
            })),
          }}
        />
      )}
      <Breadcrumbs items={[{ name: t("title"), href: "/sporsmal-og-svar" }]} />
      <header className="mb-10">
        <h1 className="text-3xl md:text-4xl">{t("title")}</h1>
        <p className="mt-4 text-xl text-muted-foreground">{t("lead")}</p>
      </header>
      {sections.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
          {t("empty")}
        </p>
      ) : (
        <>
          {sections.length > 1 && (
            <nav aria-label={t("title")} className="mb-8">
              <ul className="flex flex-wrap gap-2">
                {sections.map((s) => (
                  <li key={s.slug}>
                    <a
                      href={`#${s.slug}`}
                      className="inline-flex min-h-11 items-center rounded-full border border-input px-4 text-sm font-semibold no-underline"
                    >
                      {s.name}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          <div className="space-y-10">
            {sections.map((s) => (
              <section key={s.slug} aria-labelledby={s.slug} className="scroll-mt-24">
                <h2 id={s.slug} className="mb-4 text-2xl">
                  {s.name}
                </h2>
                <div className="divide-y divide-border rounded-xl border border-border bg-surface">
                  {s.items.map((item) => (
                    // Native disclosure: keyboard and screen-reader support for free, works without JS.
                    <details
                      key={item.id}
                      id={`sporsmal-${item.id}`}
                      className="group p-5 [&[open]>summary]:mb-3"
                    >
                      <summary className="cursor-pointer list-none text-lg font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
                        <span className="flex items-start justify-between gap-4">
                          {item.question}
                          <span
                            aria-hidden="true"
                            className="text-primary transition-transform group-open:rotate-45"
                          >
                            +
                          </span>
                        </span>
                      </summary>
                      <RichText doc={item.answer} />
                    </details>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
      <p className="mt-10">
        {t.rich("more", {
          link: (chunks) => <Link href="/sok">{chunks}</Link>,
          contact: (chunks) => <Link href="/kontakt">{chunks}</Link>,
        })}
      </p>
      <HealthDisclaimer />
    </Container>
  );
}
