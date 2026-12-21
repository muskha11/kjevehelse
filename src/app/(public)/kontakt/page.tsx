import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { ContactForm } from "@/components/contact/contact-form";
import { Breadcrumbs } from "@/components/content/breadcrumbs";
import { Callout } from "@/components/ui/callout";
import { Container } from "@/components/ui/container";
import { env } from "@/env";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("contact");
  return pageMetadata({ title: t("title"), description: t("lead"), path: "/kontakt" });
}

export default async function ContactPage() {
  const [t, nonce] = await Promise.all([
    getTranslations(),
    headers().then((h) => h.get("x-nonce") ?? undefined),
  ]);
  return (
    <Container className="max-w-2xl py-10">
      <Breadcrumbs items={[{ name: t("contact.title"), href: "/kontakt" }]} />
      <h1 className="text-3xl md:text-4xl">{t("contact.title")}</h1>
      <p className="mt-4 text-xl text-muted-foreground">{t("contact.lead")}</p>
      <Callout variant="warning" label={t("content.callout.warning")}>
        <p>{t("contact.healthWarning")}</p>
        <p className="font-semibold">{t("footer.emergency")}</p>
      </Callout>
      <ContactForm turnstileSiteKey={env.NEXT_PUBLIC_TURNSTILE_SITE_KEY} nonce={nonce} />
      <p className="mt-8 text-sm text-muted-foreground">
        {t.rich("contact.privacy", { link: (chunks) => <Link href="/personvern">{chunks}</Link> })}
      </p>
    </Container>
  );
}
