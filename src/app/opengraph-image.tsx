import { getTranslations } from "next-intl/server";

import { OG_SIZE, ogImage } from "@/lib/og";

// Built at build time from messages only (no database), so Docker builds work without a DB.
export const alt = "KjeveHelse";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image() {
  const t = await getTranslations("site");
  return ogImage({ siteName: t("name"), title: t("tagline") });
}
