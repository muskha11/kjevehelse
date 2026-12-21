import type { MetadataRoute } from "next";

import { env } from "@/env";
import { absoluteUrl } from "@/lib/seo";
import { getSitemapEntries } from "@/server/queries/sitemap";

// Read from the database on request (cached by the CDN/proxy), never at build time.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const url = (path: string) => absoluteUrl(env.APP_URL, path);
  const { pages, articles, profiles, categories, tags } = await getSitemapEntries();
  return [
    { url: url("/"), changeFrequency: "daily", priority: 1 },
    { url: url("/kunnskap"), changeFrequency: "weekly", priority: 0.9 },
    { url: url("/artikler"), changeFrequency: "daily", priority: 0.8 },
    { url: url("/fagpersoner"), changeFrequency: "weekly", priority: 0.6 },
    { url: url("/sporsmal-og-svar"), changeFrequency: "weekly", priority: 0.7 },
    { url: url("/kontakt"), changeFrequency: "yearly", priority: 0.3 },
    ...pages.map((p) => ({
      url: url(p.kind === "TOPIC" ? `/kunnskap/${p.slug}` : `/${p.slug}`),
      lastModified: p.updatedAt,
      priority: p.kind === "TOPIC" ? 0.9 : 0.3,
    })),
    ...articles.map((a) => ({
      url: url(`/artikler/${a.slug}`),
      lastModified:
        a.medicallyReviewedAt && a.medicallyReviewedAt > a.updatedAt
          ? a.medicallyReviewedAt
          : a.updatedAt,
      priority: 0.8,
    })),
    ...profiles.map((p) => ({
      url: url(`/fagpersoner/${p.slug}`),
      lastModified: p.updatedAt,
      priority: 0.5,
    })),
    ...categories.map((c) => ({
      url: url(`/kategori/${c.slug}`),
      lastModified: c.updatedAt,
      priority: 0.5,
    })),
    ...tags.map((t) => ({ url: url(`/emne/${t.slug}`), lastModified: t.createdAt, priority: 0.4 })),
  ];
}
