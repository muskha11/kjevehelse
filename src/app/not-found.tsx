import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { applyRedirect } from "@/server/redirects";

export default async function NotFound() {
  // A moved address answers with its redirect instead of the 404 page.
  await applyRedirect();
  const t = await getTranslations();
  return (
    <Container className="max-w-2xl py-24 text-center">
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="mt-2 text-3xl">{t("errors.notFoundTitle")}</h1>
      <p className="mt-4 text-muted-foreground">{t("errors.notFoundBody")}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/">{t("errors.goHome")}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/sok">{t("nav.search")}</Link>
        </Button>
      </div>
    </Container>
  );
}
