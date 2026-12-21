import { getTranslations } from "next-intl/server";

import { env } from "@/env";
import { absoluteUrl } from "@/lib/seo";
import { getLatestArticles } from "@/server/queries/articles";
import { getSettings } from "@/server/settings";

export const dynamic = "force-dynamic";

function xml(s: string): string {
  return (
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;")
      // Characters that are not allowed in XML 1.0 at all.
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
  );
}

/** RSS 2.0 feed of the 20 latest articles. */
export async function GET() {
  const [site, articles, t] = await Promise.all([
    getSettings("site"),
    getLatestArticles(20),
    getTranslations("articles"),
  ]);
  const self = absoluteUrl(env.APP_URL, "/rss.xml");
  const items = articles
    .map((a) => {
      const link = absoluteUrl(env.APP_URL, `/artikler/${a.slug}`);
      return `    <item>
      <title>${xml(a.title)}</title>
      <link>${xml(link)}</link>
      <guid isPermaLink="true">${xml(link)}</guid>
      <description>${xml(a.summary)}</description>
      <dc:creator>${xml(a.authorName)}</dc:creator>${a.category ? `\n      <category>${xml(a.category.name)}</category>` : ""}${
        a.publishedAt ? `\n      <pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate>` : ""
      }
    </item>`;
    })
    .join("\n");
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${xml(`${site.name} – ${t("title")}`)}</title>
    <link>${xml(absoluteUrl(env.APP_URL, "/artikler"))}</link>
    <description>${xml(t("lead"))}</description>
    <language>nb-NO</language>
    <atom:link href="${xml(self)}" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>
`;
  return new Response(body, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=600",
    },
  });
}
