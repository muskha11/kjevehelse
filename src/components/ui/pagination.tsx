import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { dynamicRoute } from "@/lib/route";

/** Server-rendered pagination that preserves the other query parameters. */
export async function Pagination({
  page,
  totalPages,
  basePath,
  params,
}: {
  page: number;
  totalPages: number;
  basePath: string;
  params: Record<string, string | undefined>;
}) {
  if (totalPages <= 1) return null;
  const t = await getTranslations();
  const href = (p: number) => {
    const sp = new URLSearchParams(
      Object.entries(params).filter((e): e is [string, string] => !!e[1]),
    );
    sp.set("side", String(p));
    return `${basePath}?${sp.toString()}`;
  };
  const linkClass =
    "inline-flex min-h-11 items-center rounded-lg border border-input px-4 text-sm font-semibold";
  return (
    <nav aria-label={t("a11y.pagination")} className="mt-6 flex items-center justify-between gap-4">
      {page > 1 ? (
        <Link href={dynamicRoute(href(page - 1))} className={linkClass} rel="prev">
          ← {t("pagination.previous")}
        </Link>
      ) : (
        <span />
      )}
      <span className="text-sm text-muted-foreground">
        {t("pagination.page", { page, total: totalPages })}
      </span>
      {page < totalPages ? (
        <Link href={dynamicRoute(href(page + 1))} className={linkClass} rel="next">
          {t("pagination.next")} →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

export function parsePage(value: string | string[] | undefined): number {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(n) && n > 0 && n < 10_000 ? n : 1;
}
