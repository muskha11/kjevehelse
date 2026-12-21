import { getTranslations } from "next-intl/server";

import { OG_SIZE, ogImage } from "@/lib/og";
import { getPublishedPage } from "@/server/queries/pages";

export const alt = "Kunnskapssenter på KjeveHelse";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [t, page] = await Promise.all([getTranslations(), getPublishedPage(slug, "TOPIC")]);
  return ogImage({
    siteName: t("site.name"),
    eyebrow: t("knowledge.title"),
    title: page?.title ?? t("site.tagline"),
  });
}
