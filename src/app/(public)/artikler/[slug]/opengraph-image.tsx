import { getTranslations } from "next-intl/server";

import { OG_SIZE, ogImage } from "@/lib/og";
import { getArticleBySlug } from "@/server/queries/articles";

export const alt = "Artikkel på KjeveHelse";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [t, article] = await Promise.all([getTranslations(), getArticleBySlug(slug)]);
  return ogImage({
    siteName: t("site.name"),
    eyebrow: article?.category?.name ?? t("articles.title"),
    title: article?.title ?? t("site.tagline"),
  });
}
