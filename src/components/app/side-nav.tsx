"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { dynamicRoute } from "@/lib/route";
import { cn } from "@/lib/utils";

export type SideNavItem = { href: string; label: string; exact?: boolean };

export function SideNav({ items, label }: { items: SideNavItem[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label}>
      <ul className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
        {items.map((item) => {
          const active = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={dynamicRoute(item.href)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center rounded-lg px-3 text-sm font-medium whitespace-nowrap text-foreground no-underline hover:bg-muted",
                  active && "bg-primary-soft font-semibold text-primary-soft-foreground",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
