import { getTranslations } from "next-intl/server";

import { env } from "@/env";
import { renderLlmsTxt } from "@/lib/llms-txt";
import { absoluteUrl } from "@/lib/seo";
import { getLatestArticles } from "@/server/queries/articles";
import { getPublishedPages } from "@/server/queries/pages";
import { getSettings } from "@/server/settings";

export const dynamic = "force-dynamic";

/** Guide for AI tools (llmstxt.org), built from published content only. */
export async function GET() {
  const [site, topics, staticPages, articles, t] = await Promise.all([
    getSettings("site"),
    getPublishedPages("TOPIC"),
    getPublishedPages("STATIC"),
    getLatestArticles(100),
    getTranslations(),
  ]);
  const url = (path: string) => absoluteUrl(env.APP_URL, path);

  const body = renderLlmsTxt({
    name: site.name,
    summary: site.seoDefaultDescription || t("site.description"),
    notes: [t("disclaimer.short"), t("disclaimer.seekHelp")],
    sections: [
      {
        title: t("knowledge.title"),
        links: topics.map((p) => ({
          title: p.title,
          url: url(`/kunnskap/${p.slug}`),
          description: p.summary,
        })),
      },
      {
        title: t("articles.title"),
        links: articles.map((a) => ({
          title: a.title,
          url: url(`/artikler/${a.slug}`),
          description: a.summary,
        })),
      },
      {
        title: t("llms.about"),
        links: [
          {
            title: t("faqPage.title"),
            url: url("/sporsmal-og-svar"),
            description: t("faqPage.lead"),
          },
          {
            title: t("directory.title"),
            url: url("/fagpersoner"),
            description: t("directory.lead"),
          },
          ...staticPages.map((p) => ({
            title: p.title,
            url: url(`/${p.slug}`),
            description: p.summary,
          })),
        ],
      },
    ],
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=600",
    },
  });
}
