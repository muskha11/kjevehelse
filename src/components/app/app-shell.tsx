import { LogOut } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type * as React from "react";

import { Logo } from "@/components/layout/logo";
import { SkipLink } from "@/components/layout/skip-link";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { logoutAction } from "@/server/actions/auth";

import { SideNav, type SideNavItem } from "./side-nav";

/** Shell for the professional dashboard and the admin panel (not indexed, no public chrome). */
export async function AppShell({
  title,
  user,
  nav,
  children,
}: {
  title: string;
  user: { name: string; email: string };
  nav: SideNavItem[];
  children: React.ReactNode;
}) {
  const t = await getTranslations();
  return (
    <>
      <SkipLink label={t("a11y.skipToContent")} />
      <header
        role="banner"
        className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur"
      >
        <div className="flex h-16 items-center gap-4 px-4 sm:px-6">
          <Logo name={t("site.name")} />
          <span className="hidden text-sm font-semibold text-muted-foreground sm:inline">
            {title}
          </span>
          <div className="flex-1" />
          <span className="hidden text-sm text-muted-foreground md:inline" title={user.email}>
            {user.name}
          </span>
          <ThemeToggle />
          <form action={logoutAction}>
            <button
              type="submit"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold hover:bg-muted"
            >
              <LogOut aria-hidden="true" className="size-4" />
              {t("nav.logout")}
            </button>
          </form>
        </div>
      </header>
      <div className="flex flex-1 flex-col lg:flex-row">
        <aside className="border-b border-border p-3 lg:w-60 lg:shrink-0 lg:border-r lg:border-b-0 lg:p-4">
          <SideNav items={nav} label={title} />
          <Link href="/" className="mt-4 hidden px-3 text-sm text-muted-foreground lg:block">
            ← {t("dashboard.nav.viewSite")}
          </Link>
        </aside>
        <main
          id="hovedinnhold"
          tabIndex={-1}
          className="min-w-0 flex-1 p-4 focus:outline-none sm:p-6 lg:p-8"
        >
          {children}
        </main>
      </div>
    </>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl">{title}</h1>
        {description && <p className="mt-2 max-w-prose text-muted-foreground">{description}</p>}
      </div>
      {actions}
    </div>
  );
}
