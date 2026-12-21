import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { HomepageForm } from "@/components/admin/settings-forms";
import { PageHeader } from "@/components/app/app-shell";
import { HOME_SECTIONS } from "@/lib/settings";
import { requireStaff } from "@/server/auth/session";
import { db } from "@/server/db";
import { publicProfileWhere } from "@/server/queries/professionals";
import { getSettings } from "@/server/settings";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.homepage");
  return { title: t("title") };
}

export default async function HomepageAdminPage() {
  await requireStaff({ action: "content:manage" });
  const [t, home, articles, professionals] = await Promise.all([
    getTranslations("admin.homepage"),
    getSettings("homepage"),
    db.article.findMany({
      where: { status: "PUBLISHED", publishedRevisionId: { not: null } },
      orderBy: { publishedAt: "desc" },
      take: 200,
      select: { id: true, publishedRevision: { select: { title: true } } },
    }),
    db.professionalProfile.findMany({
      where: publicProfileWhere,
      orderBy: { user: { name: "asc" } },
      take: 200,
      select: { userId: true, user: { select: { name: true } } },
    }),
  ]);
  const position = new Map(home.sections.map((s, i) => [s.id, i]));
  const sectionValues = Object.fromEntries(
    HOME_SECTIONS.flatMap((id) => {
      const stored = home.sections.find((s) => s.id === id);
      return [
        [`section.${id}.visible`, stored?.visible === false ? "" : "on"],
        [`section.${id}.order`, String(((position.get(id) ?? HOME_SECTIONS.indexOf(id)) + 1) * 10)],
      ];
    }),
  );

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <HomepageForm
        initial={{
          "hero.title": home.hero.title,
          "hero.lead": home.hero.lead,
          "hero.ctaLabel": home.hero.ctaLabel,
          "hero.ctaHref": home.hero.ctaHref,
          "whatIs.title": home.whatIs.title,
          "whatIs.body": home.whatIs.body,
          "trust.title": home.trust.title,
          "trust.body": home.trust.body,
          "trust.ctaLabel": home.trust.ctaLabel,
          "trust.ctaHref": home.trust.ctaHref,
          "cta.title": home.cta.title,
          "cta.body": home.cta.body,
          "cta.buttonLabel": home.cta.buttonLabel,
          "cta.buttonHref": home.cta.buttonHref,
          ...sectionValues,
        }}
        articles={articles.map((a) => ({
          id: a.id,
          title: a.publishedRevision?.title ?? a.id,
          featured: home.featuredArticleIds.includes(a.id),
        }))}
        professionals={professionals.map((p) => ({
          id: p.userId,
          name: p.user.name,
          featured: home.featuredProfessionalIds.includes(p.userId),
        }))}
      />
    </>
  );
}
