import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";

export default async function Forbidden() {
  const t = await getTranslations();
  return (
    <main id="hovedinnhold" className="mx-auto max-w-2xl px-4 py-24 text-center">
      <p className="text-sm font-semibold text-primary">403</p>
      <h1 className="mt-2 text-3xl">{t("admin.forbiddenTitle")}</h1>
      <p className="mt-4 text-muted-foreground">{t("admin.forbiddenBody")}</p>
      <Button asChild className="mt-8">
        <Link href="/">{t("errors.goHome")}</Link>
      </Button>
    </main>
  );
}
