import { BadgeCheck, MapPin } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import type { ProfessionalCard as Card } from "@/server/queries/professionals";

import { Avatar } from "./avatar";

export async function ProfessionalCard({ p, headingLevel = 2 }: { p: Card; headingLevel?: 2 | 3 }) {
  const t = await getTranslations();
  const Heading = `h${headingLevel}` as const;
  return (
    <article className="group relative flex h-full gap-4 rounded-xl border border-border bg-surface p-5 shadow-soft hover:border-primary">
      <Avatar name={p.name} photo={p.photo} className="size-16 shrink-0 text-xl" />
      <div className="min-w-0">
        <Heading className="text-lg font-semibold">
          <Link
            href={`/fagpersoner/${p.slug}`}
            className="text-foreground no-underline group-hover:underline after:absolute after:inset-0 after:rounded-xl"
          >
            {p.name}
          </Link>
        </Heading>
        <p className="text-muted-foreground">{p.title ?? t(`professions.${p.profession}`)}</p>
        {(p.workplace || p.city) && (
          <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin aria-hidden="true" className="size-4 shrink-0" />
            {[p.workplace, p.city].filter(Boolean).join(", ")}
          </p>
        )}
        <p className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-tip-foreground">
          <BadgeCheck aria-hidden="true" className="size-4" />
          {t("directory.verified")}
        </p>
      </div>
    </article>
  );
}
