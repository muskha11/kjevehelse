import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { JsonLd } from "@/components/seo/json-ld";
import { dynamicRoute } from "@/lib/route";
import { breadcrumbJsonLd, type Crumb } from "@/lib/seo";
import { env } from "@/env";

/** Visible breadcrumb trail plus matching BreadcrumbList JSON-LD. The last crumb is the current page. */
export async function Breadcrumbs({ items }: { items: Crumb[] }) {
  const t = await getTranslations();
  const all = [{ name: t("nav.home"), href: "/" }, ...items];
  return (
    <>
      <nav aria-label={t("a11y.breadcrumbs")} className="mb-6 text-sm">
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
          {all.map((c, i) => {
            const last = i === all.length - 1;
            return (
              <li key={c.href} className="flex items-center gap-2">
                {last ? (
                  <span aria-current="page" className="text-foreground">
                    {c.name}
                  </span>
                ) : (
                  <>
                    <Link href={dynamicRoute(c.href)} className="text-muted-foreground">
                      {c.name}
                    </Link>
                    <span aria-hidden="true">/</span>
                  </>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      <JsonLd data={breadcrumbJsonLd(env.APP_URL, all)} />
    </>
  );
}
