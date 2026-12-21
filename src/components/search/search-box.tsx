"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Suggestion = { title: string; href: string };

/**
 * Search form with an ARIA 1.2 combobox for title suggestions. Without JavaScript it is a
 * plain GET form to /sok.
 */
export function SearchBox({
  defaultValue = "",
  autoFocus = false,
}: {
  defaultValue?: string;
  autoFocus?: boolean;
}) {
  const t = useTranslations("search");
  const router = useRouter();
  const listId = useId();
  const [q, setQ] = useState(defaultValue);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const timer = setTimeout(() => {
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;
      fetch(`/api/search/suggest?q=${encodeURIComponent(term)}`, { signal: controller.signal })
        .then((r) => (r.ok ? (r.json() as Promise<Suggestion[]>) : []))
        .then((data) => {
          setItems(data);
          setActive(-1);
        })
        .catch(() => undefined);
    }, 200);
    return () => clearTimeout(timer);
  }, [q]);

  // Suggestions for an earlier, longer term are not shown once the term is too short.
  const shown = q.trim().length >= 2 ? items : [];
  const expanded = open && shown.length > 0;
  const go = (href: string) => router.push(href as Parameters<typeof router.push>[0]);

  return (
    <form
      action="/sok"
      method="get"
      role="search"
      className="relative flex gap-2"
      onSubmit={(e) => {
        const chosen = expanded && active >= 0 ? shown[active] : undefined;
        if (chosen) {
          e.preventDefault();
          go(chosen.href);
        }
      }}
    >
      <label htmlFor="sok-q" className="sr-only">
        {t("label")}
      </label>
      <div className="relative flex-1">
        <Input
          id="sok-q"
          name="q"
          type="search"
          value={q}
          autoFocus={autoFocus}
          autoComplete="off"
          role="combobox"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (!expanded) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => (a + 1) % shown.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => (a <= 0 ? shown.length - 1 : a - 1));
            } else if (e.key === "Escape") setOpen(false);
          }}
          className="h-12"
        />
        <ul
          id={listId}
          role="listbox"
          aria-label={t("suggestions")}
          hidden={!expanded}
          className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-border bg-surface shadow-lg"
        >
          {shown.map((s, i) => (
            <li
              key={s.href}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className="cursor-pointer px-4 py-3 aria-selected:bg-primary-soft"
              onMouseDown={(e) => {
                e.preventDefault();
                go(s.href);
              }}
            >
              {s.title}
            </li>
          ))}
        </ul>
      </div>
      <Button type="submit" size="lg" className="h-12">
        {t("submit")}
      </Button>
    </form>
  );
}
