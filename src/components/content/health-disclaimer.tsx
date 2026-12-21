import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Callout } from "@/components/ui/callout";

/** Shown on every health-content page (topics and articles). */
export async function HealthDisclaimer() {
  const t = await getTranslations();
  return (
    <Callout variant="info" label={t("content.callout.info")} className="print:border-black">
      <p>{t("disclaimer.short")}</p>
      <p>{t("disclaimer.seekHelp")}</p>
      <p className="font-semibold">{t("footer.emergency")}</p>
      <p>
        <Link href="/ansvarsfraskrivelse">{t("footer.disclaimer")}</Link>
      </p>
    </Callout>
  );
}
