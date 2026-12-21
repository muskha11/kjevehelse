import type { Route } from "next";

/** Top-level navigation. Labels are message keys under `nav`. */
export const NAV_ITEMS = [
  { key: "articles", href: "/artikler" },
  { key: "professionals", href: "/fagpersoner" },
  { key: "faq", href: "/sporsmal-og-svar" },
  { key: "about", href: "/om-oss" },
] as const satisfies readonly { key: string; href: Route }[];

export type NavTopic = { slug: string; title: string; icon: string };
