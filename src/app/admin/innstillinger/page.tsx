import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SiteSettingsForm, UploadSettingsForm } from "@/components/admin/settings-forms";
import { PageHeader } from "@/components/app/app-shell";
import { requireStaff } from "@/server/auth/session";
import { getSettings } from "@/server/settings";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.settings");
  return { title: t("title") };
}

const onOff = (b: boolean) => (b ? "on" : "");
const linkLines = (links: { label: string; url?: string; href?: string }[]) =>
  links.map((l) => `${l.label} | ${l.url ?? l.href}`).join("\n");

export default async function SettingsPage() {
  await requireStaff({ action: "settings:manage" });
  const [t, site, uploads] = await Promise.all([
    getTranslations("admin.settings"),
    getSettings("site"),
    getSettings("uploads"),
  ]);
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <div className="space-y-12">
        <SiteSettingsForm
          initial={{
            name: site.name,
            tagline: site.tagline,
            seoDefaultDescription: site.seoDefaultDescription,
            contactEmail: site.contactEmail,
            contactPhone: site.contactPhone ?? "",
            organisation: site.organisation ?? "",
            address: site.address ?? "",
            socialLinks: linkLines(site.socialLinks),
            footerLinks: linkLines(site.footerLinks),
            "announcement.enabled": onOff(site.announcement.enabled),
            "announcement.text": site.announcement.text,
            "announcement.href": site.announcement.href ?? "",
            "announcement.variant": site.announcement.variant,
            registrationOpen: onOff(site.registrationOpen),
            maintenanceMode: onOff(site.maintenanceMode),
            maintenanceMessage: site.maintenanceMessage,
          }}
        />
        <UploadSettingsForm
          initial={Object.fromEntries(Object.entries(uploads).map(([k, n]) => [k, String(n)]))}
        />
      </div>
    </>
  );
}
