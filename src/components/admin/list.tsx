import Link from "next/link";
import type * as React from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dynamicRoute } from "@/lib/route";
import { cn } from "@/lib/utils";

/** Building blocks shared by the admin list pages (server components). */

export function FilterTabs<T extends string>({
  label,
  items,
  current,
  href,
}: {
  label: string;
  items: readonly { value: T; label: string; count?: number }[];
  current: T;
  href: (value: T) => string;
}) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-2">
        {items.map((f) => (
          <li key={f.value}>
            <Link
              href={dynamicRoute(href(f.value))}
              aria-current={f.value === current ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-full border border-input px-4 text-sm font-semibold no-underline",
                f.value === current && "border-primary bg-primary text-primary-foreground",
              )}
            >
              {f.label}
              {f.count !== undefined && (
                <span className="tabular-nums opacity-80">({f.count})</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function SearchForm({
  label,
  q,
  hidden = {},
}: {
  label: string;
  q: string;
  hidden?: Record<string, string | undefined>;
}) {
  return (
    <form role="search" className="flex gap-2">
      {Object.entries(hidden).map(([k, v]) =>
        v ? <input key={k} type="hidden" name={k} value={v} /> : null,
      )}
      <label htmlFor="admin-q" className="sr-only">
        {label}
      </label>
      <Input
        id="admin-q"
        name="q"
        type="search"
        defaultValue={q}
        placeholder={label}
        className="w-64"
      />
      <Button type="submit" variant="outline">
        {label}
      </Button>
    </form>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
      {children}
    </p>
  );
}

export function DataTable({
  caption,
  columns,
  children,
}: {
  caption: string;
  columns: readonly (string | { label: string; srOnly?: boolean; className?: string })[];
  children: React.ReactNode;
}) {
  return (
    // Focusable and labelled so keyboard users can scroll wide tables on small screens (WCAG 2.1.1).
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className="overflow-x-auto rounded-xl border border-border bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-border bg-surface-sunken">
          <tr>
            {columns.map((c) => {
              const col = typeof c === "string" ? { label: c } : c;
              return (
                <th key={col.label} scope="col" className={cn("p-3", col.className)}>
                  <span className={col.srOnly ? "sr-only" : undefined}>{col.label}</span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
    </div>
  );
}

export const cell = "p-3 align-top";
