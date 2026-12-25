import type { MetadataRoute } from "next";

import { env } from "@/env";
import { absoluteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

/** Only the real production site is indexable; staging, test and local hosts ask robots to stay away. */
export function isIndexableHost(appUrl: string, nodeEnv: string): boolean {
  return (
    nodeEnv === "production" &&
    !/localhost|127\.0\.0\.1|staging|stage\.|test|preview|dev\./i.test(appUrl)
  );
}

export default function robots(): MetadataRoute.Robots {
  if (!isIndexableHost(env.APP_URL, env.NODE_ENV))
    return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // contentsignals.org: AI tools may find and quote the content, but not train models on it.
      other: { "Content-Signal": "search=yes, ai-input=yes, ai-train=no" },
      disallow: [
        "/admin",
        "/dashboard",
        "/api/",
        "/sok",
        "/logg-inn",
        "/registrer",
        "/glemt-passord",
        "/tilbakestill-passord",
        "/bekreft-epost",
        "/to-faktor",
      ],
    },
    sitemap: absoluteUrl(env.APP_URL, "/sitemap.xml"),
    host: env.APP_URL,
  };
}
