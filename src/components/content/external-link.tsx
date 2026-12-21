import { ExternalLink as ExternalIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type * as React from "react";

/** Link to another site: opens in the same tab, safe rel, visible + announced external indicator. */
export async function ExternalLink({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  const t = await getTranslations("a11y");
  return (
    <a href={href} rel="noopener noreferrer" className={className}>
      {children}
      <ExternalIcon aria-hidden="true" className="ml-1 inline size-3.5 align-baseline" />
      <span className="sr-only"> {t("externalLink")}</span>
    </a>
  );
}
