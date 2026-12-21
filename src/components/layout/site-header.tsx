import { Search } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { TOPICS } from "@/lib/topics";

import { DesktopNav } from "./desktop-nav";
import { Logo } from "./logo";
import { MobileNav } from "./mobile-nav";
import type { NavTopic } from "./nav-items";
import { ThemeToggle } from "./theme-toggle";

export type HeaderAccount = { href: "/dashboard" | "/admin" | "/logg-inn"; label: string };

export async function SiteHeader({
  siteName,
  account,
}: {
  siteName: string;
  account: HeaderAccount;
}) {
  const t = await getTranslations();
  const topics: NavTopic[] = TOPICS.map((topic) => ({
    slug: topic.slug,
    icon: topic.icon,
    title: t(`topics.${topic.slug}`),
  }));

  return (
    <header
      role="banner"
      className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85"
    >
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Logo name={siteName} />
        <div className="flex-1">
          <DesktopNav topics={topics} />
        </div>
        <form action="/sok" method="get" role="search" className="relative hidden xl:block">
          <label htmlFor="header-search" className="sr-only">
            {t("nav.search")}
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            id="header-search"
            name="q"
            type="search"
            placeholder={t("nav.searchPlaceholder")}
            className="h-11 w-64 rounded-lg border border-input bg-surface pr-3 pl-9 text-sm placeholder:text-muted-foreground focus-visible:border-ring"
          />
        </form>
        <Link
          href="/sok"
          className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-muted xl:hidden"
          aria-label={t("nav.search")}
        >
          <Search aria-hidden="true" className="size-5" />
        </Link>
        <ThemeToggle />
        <Link
          href={account.href}
          className="hidden min-h-11 items-center rounded-lg border border-input px-4 text-sm font-semibold whitespace-nowrap text-foreground no-underline hover:bg-muted lg:inline-flex"
        >
          {account.label}
        </Link>
        <MobileNav topics={topics} account={account} />
      </div>
    </header>
  );
}
