import "server-only";

import { McpServer } from "@modelcontextprotocol/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";

import { env } from "@/env";
import { docToPlainText } from "@/lib/editor/analyze";
import { splitHighlight } from "@/lib/highlight";
import { absoluteUrl, sitePath } from "@/lib/seo";

import { getArticleBySlug } from "../queries/articles";
import { getPublishedPage } from "../queries/pages";
import { search } from "../search/search";
import { getSettings } from "../settings";

/**
 * Public, read-only MCP server. It exposes only what anonymous visitors can already read, through
 * the same queries as the pages. Queries can reveal health concerns, so they are never logged.
 */
export const MCP_PATH = "/mcp";
const MCP_VERSION = "1.0.0";
const MAX_HITS = 10;

export async function getMcpInfo() {
  const [site, t] = await Promise.all([getSettings("site"), getTranslations("mcp")]);
  return {
    serverInfo: { name: "kjevehelse", title: site.name, version: MCP_VERSION },
    description: t("description"),
    tools: {
      search: { name: "search_content", title: t("search.title"), description: t("search.lead") },
      read: { name: "get_page", title: t("read.title"), description: t("read.lead") },
    },
  };
}

type PublicText = {
  title: string;
  summary: string;
  body: string;
  author?: string;
  reviewer: string | null;
  reviewedAt: string | null;
  sources: string[];
};

async function readPublicText(path: string): Promise<PublicText | null> {
  const [first, second, ...rest] = path.split("/").slice(1);
  if (!first || rest.length > 0) return null;
  if (first === "artikler" && second) {
    const a = await getArticleBySlug(second);
    return (
      a && {
        title: a.title,
        summary: a.summary,
        body: docToPlainText(a.content),
        author: a.author.name,
        reviewer: a.reviewerName,
        reviewedAt: a.medicallyReviewedAt,
        sources: a.references.map((r) =>
          [`[${r.number}] ${r.authors}`, r.title, r.journal, r.year, r.doi && `doi:${r.doi}`, r.url]
            .filter(Boolean)
            .join(". "),
        ),
      }
    );
  }
  if (second && first !== "kunnskap") return null;
  const page = await getPublishedPage(second ?? first, second ? "TOPIC" : "STATIC");
  return (
    page && {
      title: page.title,
      summary: page.summary,
      body: docToPlainText(page.content),
      reviewer: page.reviewedByName,
      reviewedAt: page.medicallyReviewedAt,
      sources: [],
    }
  );
}

export async function createPublicMcpServer(): Promise<McpServer> {
  const [info, t, disclaimer] = await Promise.all([
    getMcpInfo(),
    getTranslations("mcp"),
    getTranslations("disclaimer"),
  ]);
  const notice = `${disclaimer("short")} ${disclaimer("seekHelp")}`;
  const server = new McpServer(info.serverInfo, { instructions: `${info.description} ${notice}` });
  const annotations = { readOnlyHint: true, openWorldHint: false };
  const text = (value: string) => ({ content: [{ type: "text" as const, text: value }] });

  server.registerTool(
    info.tools.search.name,
    {
      ...info.tools.search,
      annotations,
      inputSchema: z.object({ query: z.string().min(2).max(200).describe(t("search.query")) }),
    },
    async ({ query }) => {
      const hits = (await search(query)).slice(0, MAX_HITS);
      if (hits.length === 0) return text(t("search.empty"));
      const items = hits.map((hit) => {
        const snippet = splitHighlight(hit.snippet)
          .map((s) => s.text)
          .join("");
        return `${hit.title}\n${absoluteUrl(env.APP_URL, hit.href)}\n${snippet}`;
      });
      return text([...items, notice].join("\n\n"));
    },
  );

  server.registerTool(
    info.tools.read.name,
    {
      ...info.tools.read,
      annotations,
      inputSchema: z.object({ url: z.string().min(1).max(300).describe(t("read.url")) }),
    },
    async ({ url }) => {
      const path = sitePath(url, env.APP_URL);
      const page = path ? await readPublicText(path) : null;
      if (!path || !page) return { ...text(t("read.notFound")), isError: true };
      const facts = [
        t("read.source", { url: absoluteUrl(env.APP_URL, path) }),
        page.author && t("read.author", { name: page.author }),
        page.reviewer && t("read.reviewer", { name: page.reviewer }),
        page.reviewedAt && t("read.reviewed", { date: page.reviewedAt.slice(0, 10) }),
      ].filter(Boolean);
      return text(
        [
          `# ${page.title}`,
          facts.join("\n"),
          page.summary,
          page.body,
          page.sources.length > 0 && `${t("read.sources")}\n${page.sources.join("\n")}`,
          notice,
        ]
          .filter(Boolean)
          .join("\n\n"),
      );
    },
  );
  return server;
}
