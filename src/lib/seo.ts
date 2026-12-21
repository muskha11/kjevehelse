import type { Metadata } from "next";

/** Absolute URL on the site. `base` is APP_URL (no trailing slash). */
export function absoluteUrl(base: string, path: string): string {
  return `${base.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}

export type Crumb = { name: string; href: string };

export function breadcrumbJsonLd(base: string, crumbs: Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: absoluteUrl(base, c.href),
    })),
  };
}

/** Shared metadata for content pages: canonical URL plus Open Graph basics. */
export function pageMetadata(opts: {
  title: string;
  description: string;
  path: string;
  type?: "website" | "article";
  publishedTime?: string | null;
  modifiedTime?: string | null;
  authors?: string[];
  noindex?: boolean;
}): Metadata {
  return {
    title: opts.title,
    description: opts.description,
    alternates: { canonical: opts.path },
    openGraph: {
      title: opts.title,
      description: opts.description,
      url: opts.path,
      type: opts.type ?? "website",
      locale: "nb_NO",
      ...(opts.type === "article" && {
        publishedTime: opts.publishedTime ?? undefined,
        modifiedTime: opts.modifiedTime ?? undefined,
        authors: opts.authors,
      }),
    },
    twitter: { card: "summary_large_image", title: opts.title, description: opts.description },
    ...(opts.noindex && { robots: { index: false, follow: true } }),
  };
}
