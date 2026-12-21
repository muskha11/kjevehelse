"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("errors");
  return (
    <main id="hovedinnhold" className="mx-auto max-w-2xl px-4 py-24 text-center">
      <h1 className="text-3xl">{t("serverTitle")}</h1>
      <p className="mt-4 text-muted-foreground">{t("serverBody")}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>{t("tryAgain")}</Button>
        <Button asChild variant="outline">
          <Link href="/">{t("goHome")}</Link>
        </Button>
      </div>
    </main>
  );
}
