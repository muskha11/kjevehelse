import { getTranslations } from "next-intl/server";

import type { TocEntry } from "@/lib/editor/analyze";
import { cn } from "@/lib/utils";

/** In-page navigation. Shown only when it helps (three or more H2/H3 headings). */
export async function TableOfContents({
  entries,
  className,
  id = "toc",
}: {
  entries: TocEntry[];
  className?: string;
  /** Unique per page: the TOC can appear twice (mobile inline, desktop sidebar). */
  id?: string;
}) {
  const visible = entries.filter((e) => e.level <= 3);
  if (visible.length < 3) return null;
  const t = await getTranslations("content");
  return (
    <nav
      aria-labelledby={`${id}-title`}
      className={cn("rounded-xl border border-border bg-surface p-5 text-sm", className)}
    >
      <h2 id={`${id}-title`} className="mb-3 text-base font-semibold">
        {t("toc")}
      </h2>
      <ol className="space-y-2">
        {visible.map((e) => (
          <li key={e.id} className={cn(e.level === 3 && "pl-4")}>
            <a href={`#${e.id}`} className="text-foreground no-underline hover:underline">
              {e.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
