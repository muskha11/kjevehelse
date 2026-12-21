import { z } from "zod";

import type { Identifier, ReferenceInput } from "@/lib/validation/reference";

/**
 * Metadata lookup for references. SSRF-safe by construction: only two fixed hosts, identifiers are
 * validated before they are put into the path/query (and URL-encoded), redirects are refused,
 * responses are time-limited and size-capped, and the JSON is schema-checked.
 */

const MAX_RESPONSE_BYTES = 1024 * 1024;
const TIMEOUT_MS = 8000;
const USER_AGENT = "KjeveHelse reference lookup";

export class LookupNotFound extends Error {}

async function getJson(url: URL, fetcher: typeof fetch): Promise<unknown> {
  if (
    !["api.crossref.org", "eutils.ncbi.nlm.nih.gov"].includes(url.hostname) ||
    url.protocol !== "https:"
  ) {
    throw new Error("Host not allowed");
  }
  const res = await fetcher(url, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 404) throw new LookupNotFound();
  if (!res.ok) throw new Error(`Lookup failed with ${res.status}`);
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > MAX_RESPONSE_BYTES) throw new Error("Response too large");
  const text = await res.text();
  if (text.length > MAX_RESPONSE_BYTES) throw new Error("Response too large");
  return JSON.parse(text) as unknown;
}

const crossrefSchema = z.object({
  message: z.object({
    title: z.array(z.string()).optional(),
    author: z
      .array(
        z.object({
          family: z.string().optional(),
          given: z.string().optional(),
          name: z.string().optional(),
        }),
      )
      .optional(),
    "container-title": z.array(z.string()).optional(),
    "short-container-title": z.array(z.string()).optional(),
    issued: z
      .object({ "date-parts": z.array(z.array(z.number().nullable())).optional() })
      .optional(),
    volume: z.string().optional(),
    issue: z.string().optional(),
    page: z.string().optional(),
    DOI: z.string(),
  }),
});

/** "Hansen Kari Mette" → "Hansen KM" (Vancouver), at most six authors then "et al." */
export function vancouverAuthors(
  authors: { family?: string; given?: string; name?: string }[],
): string {
  const names = authors.map((a) => {
    if (a.family) {
      const initials = (a.given ?? "")
        .split(/[\s-]+/)
        .filter(Boolean)
        .map((p) => p[0]?.toUpperCase())
        .join("");
      return `${a.family}${initials ? ` ${initials}` : ""}`;
    }
    return a.name ?? "";
  });
  const clean = names.filter(Boolean);
  return clean.length > 6 ? `${clean.slice(0, 6).join(", ")}, et al` : clean.join(", ");
}

const stripTags = (s: string) =>
  s
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();

async function crossref(doi: string, fetcher: typeof fetch): Promise<Omit<ReferenceInput, "key">> {
  const url = new URL(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
  const { message: m } = crossrefSchema.parse(await getJson(url, fetcher));
  const year = m.issued?.["date-parts"]?.[0]?.[0] ?? undefined;
  return {
    authors: vancouverAuthors(m.author ?? []) || "Ukjent forfatter",
    title: stripTags(m.title?.[0] ?? doi).slice(0, 1000),
    journal: (m["short-container-title"]?.[0] ?? m["container-title"]?.[0])?.slice(0, 300),
    year: year ?? undefined,
    volume: m.volume?.slice(0, 40),
    issue: m.issue?.slice(0, 40),
    pages: m.page?.slice(0, 40),
    doi: m.DOI.toLowerCase(),
  };
}

const pubmedSchema = z.object({
  result: z.record(
    z.string(),
    z.union([
      z.array(z.string()),
      z.object({
        title: z.string().optional(),
        authors: z
          .array(z.object({ name: z.string(), authtype: z.string().optional() }))
          .optional(),
        source: z.string().optional(),
        pubdate: z.string().optional(),
        volume: z.string().optional(),
        issue: z.string().optional(),
        pages: z.string().optional(),
        error: z.string().optional(),
        articleids: z.array(z.object({ idtype: z.string(), value: z.string() })).optional(),
      }),
    ]),
  ),
});

async function pubmed(pmid: string, fetcher: typeof fetch): Promise<Omit<ReferenceInput, "key">> {
  const url = new URL("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi");
  url.search = new URLSearchParams({
    db: "pubmed",
    id: pmid,
    retmode: "json",
    tool: "kjevehelse",
  }).toString();
  const data = pubmedSchema.parse(await getJson(url, fetcher));
  const r = data.result[pmid];
  if (!r || Array.isArray(r) || r.error || !r.title) throw new LookupNotFound();
  const year = Number(/\d{4}/.exec(r.pubdate ?? "")?.[0]);
  const doi = r.articleids?.find((a) => a.idtype === "doi")?.value;
  const authors = (r.authors ?? [])
    .filter((a) => !a.authtype || a.authtype === "Author")
    .map((a) => a.name);
  return {
    authors:
      (authors.length > 6 ? `${authors.slice(0, 6).join(", ")}, et al` : authors.join(", ")) ||
      "Ukjent forfatter",
    title: stripTags(r.title).slice(0, 1000),
    journal: r.source?.slice(0, 300),
    year: Number.isFinite(year) ? year : undefined,
    volume: r.volume || undefined,
    issue: r.issue || undefined,
    pages: r.pages || undefined,
    doi: doi && /^10\.\d{4,9}\/\S+$/.test(doi) ? doi.toLowerCase() : undefined,
    pmid,
  };
}

export async function lookupReference(
  id: Identifier,
  fetcher: typeof fetch = fetch,
): Promise<Omit<ReferenceInput, "key">> {
  return id.type === "doi" ? crossref(id.value, fetcher) : pubmed(id.value, fetcher);
}
