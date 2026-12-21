import type { Route } from "next";

import { route } from "@/lib/route";

/** Top-level navigation. Labels are message keys under `nav`. */
export const NAV_ITEMS = [
  { key: "articles", href: "/artikler" },
  { key: "professionals", href: "/fagpersoner" },
  { key: "faq", href: "/sporsmal-og-svar" },
  { key: "about", href: route("/om-oss") },
] as const satisfies readonly { key: string; href: Route }[];

export type NavTopic = { slug: string; title: string; icon: string };
