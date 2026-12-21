"use client";

import { Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { useState } from "react";

import { Input } from "@/components/ui/input";
import { route } from "@/lib/route";

import { NAV_ITEMS, type NavTopic } from "./nav-items";
import { TopicIcon } from "./topic-icon";

const itemClass =
  "flex min-h-12 items-center gap-3 rounded-lg px-3 text-base font-medium text-foreground no-underline hover:bg-muted aria-[current=page]:bg-primary-soft aria-[current=page]:text-primary-soft-foreground";

export function MobileNav({
  topics,
  account,
}: {
  topics: NavTopic[];
  account: { href: "/dashboard" | "/admin" | "/logg-inn"; label: string };
}) {
  const t = useTranslations("nav");
  const a11y = useTranslations("a11y");
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const current = (href: string) => (pathname === href ? ("page" as const) : undefined);
  const close = () => setOpen(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-muted lg:hidden"
        aria-label={a11y("openMenu")}
      >
        <Menu aria-hidden="true" className="size-6" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="data-[state=open]:animate-in fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-[min(24rem,100vw)] flex-col overflow-y-auto bg-background p-4 shadow-soft focus:outline-none">
          <div className="mb-4 flex items-center justify-between">
            <Dialog.Title className="text-lg font-bold">{a11y("mainNav")}</Dialog.Title>
            <Dialog.Close
              className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-muted"
              aria-label={a11y("closeMenu")}
            >
              <X aria-hidden="true" className="size-6" />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">{t("knowledgeIntro")}</Dialog.Description>

          <form
            action="/sok"
            method="get"
            role="search"
            className="mb-4 flex gap-2"
            onSubmit={close}
          >
            <label htmlFor="mobile-search" className="sr-only">
              {t("search")}
            </label>
            <Input id="mobile-search" name="q" type="search" placeholder={t("searchPlaceholder")} />
            <button
              type="submit"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"
              aria-label={t("search")}
            >
              <Search aria-hidden="true" className="size-5" />
            </button>
          </form>

          <nav aria-label={a11y("mainNav")}>
            <p className="px-3 pt-2 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {t("knowledge")}
            </p>
            <ul>
              {topics.map((topic) => {
                const href = route(`/kunnskap/${topic.slug}`);
                return (
                  <li key={topic.slug}>
                    <Link
                      href={href}
                      className={itemClass}
                      aria-current={current(href)}
                      onClick={close}
                    >
                      <TopicIcon name={topic.icon} className="size-5 text-primary" />
                      {topic.title}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <hr className="my-3" />
            <ul>
              {NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={itemClass}
                    aria-current={current(item.href)}
                    onClick={close}
                  >
                    {t(item.key)}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/kontakt"
                  className={itemClass}
                  aria-current={current("/kontakt")}
                  onClick={close}
                >
                  {t("contact")}
                </Link>
              </li>
              <li>
                <Link href={account.href} className={itemClass} onClick={close}>
                  {account.label}
                </Link>
              </li>
            </ul>
          </nav>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
