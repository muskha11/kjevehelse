import type { Route } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import type { SiteSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

export async function AnnouncementBar({
  announcement,
}: {
  announcement: SiteSettings["announcement"];
}) {
  if (!announcement.enabled || !announcement.text) return null;
  const t = await getTranslations("a11y");
  const tone =
    announcement.variant === "warning"
      ? "bg-warning text-warning-foreground"
      : "bg-primary-soft text-primary-soft-foreground";
  return (
    <div
      className={cn("px-4 py-2 text-center text-sm font-medium", tone)}
      role="region"
      aria-label={t("announcement")}
    >
      {announcement.href ? (
        <Link href={announcement.href as Route} className="underline underline-offset-4">
          {announcement.text}
        </Link>
      ) : (
        announcement.text
      )}
    </div>
  );
}
