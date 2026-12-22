import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Container } from "@/components/ui/container";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.delete");
  return { title: t("doneTitle"), robots: { index: false } };
}

export default async function AccountDeletedPage() {
  const t = await getTranslations("account.delete");
  return (
    <Container className="py-16">
      <h1 className="text-3xl">{t("doneTitle")}</h1>
      <p className="mt-4 max-w-prose text-lg">{t("doneBody")}</p>
    </Container>
  );
}
