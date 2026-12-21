"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { NavigationMenu } from "radix-ui";

import { cn } from "@/lib/utils";

import { NAV_ITEMS, type NavTopic } from "./nav-items";
import { TopicIcon } from "./topic-icon";

const linkClass =
  "inline-flex min-h-11 items-center gap-1 rounded-lg px-2.5 text-sm font-semibold whitespace-nowrap text-foreground no-underline hover:bg-muted aria-[current=page]:text-primary xl:px-3";

export function DesktopNav({ topics }: { topics: NavTopic[] }) {
  const t = useTranslations("nav");
  const a11y = useTranslations("a11y");
  const pathname = usePathname();
  const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <NavigationMenu.Root aria-label={a11y("mainNav")} className="relative hidden lg:block">
      <NavigationMenu.List className="flex items-center gap-1">
        <NavigationMenu.Item>
          <NavigationMenu.Trigger
            className={cn(linkClass, "group", isCurrent("/kunnskap") && "text-primary")}
          >
            {t("knowledge")}
            <ChevronDown
              aria-hidden="true"
              className="size-4 transition-transform group-data-[state=open]:rotate-180"
            />
          </NavigationMenu.Trigger>
          <NavigationMenu.Content className="absolute top-full left-0 mt-2 w-[min(46rem,90vw)] rounded-xl border border-border bg-surface p-5 shadow-soft">
            <p className="mb-3 text-sm text-muted-foreground">{t("knowledgeIntro")}</p>
            <ul className="grid grid-cols-2 gap-1">
              {topics.map((topic) => (
                <li key={topic.slug}>
                  <NavigationMenu.Link asChild active={isCurrent(`/kunnskap/${topic.slug}`)}>
                    <Link
                      href={`/kunnskap/${topic.slug}`}
                      className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-foreground no-underline hover:bg-primary-soft data-active:text-primary"
                    >
                      <TopicIcon name={topic.icon} className="size-5 text-primary" />
                      {topic.title}
                    </Link>
                  </NavigationMenu.Link>
                </li>
              ))}
            </ul>
            <NavigationMenu.Link asChild>
              <Link
                href="/kunnskap"
                className="mt-3 inline-flex min-h-11 items-center px-3 text-sm font-semibold text-primary"
              >
                {t("allTopics")} →
              </Link>
            </NavigationMenu.Link>
          </NavigationMenu.Content>
        </NavigationMenu.Item>
        {NAV_ITEMS.map((item) => (
          <NavigationMenu.Item key={item.href}>
            <NavigationMenu.Link asChild active={isCurrent(item.href)}>
              <Link
                href={item.href}
                className={linkClass}
                aria-current={isCurrent(item.href) ? "page" : undefined}
              >
                {t(item.key)}
              </Link>
            </NavigationMenu.Link>
          </NavigationMenu.Item>
        ))}
      </NavigationMenu.List>
    </NavigationMenu.Root>
  );
}
