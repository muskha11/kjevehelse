import { describe, expect, it, vi } from "vitest";

import { parseIdentifier } from "@/lib/validation/reference";

import { lookupReference, vancouverAuthors } from "./lookup";

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

describe("parseIdentifier", () => {
  it("accepts DOIs and PMIDs in the forms people paste", () => {
    expect(parseIdentifier("10.1000/xyz123")).toEqual({ type: "doi", value: "10.1000/xyz123" });
    expect(parseIdentifier("https://doi.org/10.1000/ABC.1")).toEqual({
      type: "doi",
      value: "10.1000/ABC.1",
    });
    expect(parseIdentifier("doi: 10.1000/x.")).toEqual({ type: "doi", value: "10.1000/x" });
    expect(parseIdentifier("PMID: 12345678")).toEqual({ type: "pmid", value: "12345678" });
    expect(parseIdentifier("https://pubmed.ncbi.nlm.nih.gov/123/")).toEqual({
      type: "pmid",
      value: "123",
    });
  });

  it("rejects anything that could steer the request elsewhere", () => {
    for (const bad of [
      "http://169.254.169.254/latest/meta-data",
      "https://example.com/10.1000/x",
      "10.1000/x y",
      "file:///etc/passwd",
      "1234567890123",
      "",
    ]) {
      expect(parseIdentifier(bad), bad).toBeNull();
    }
  });
});

describe("lookupReference", () => {
  it("maps Crossref metadata to a Vancouver reference and URL-encodes the DOI", async () => {
    const fetcher = vi.fn(async () =>
      json({
        message: {
          title: ["A <i>trial</i> of splints"],
          author: [
            { family: "Hansen", given: "Kari Mette" },
            { family: "Berg", given: "Ola" },
          ],
          "short-container-title": ["J Oral Rehabil"],
          issued: { "date-parts": [[2020, 5]] },
          volume: "47",
          issue: "3",
          page: "1-9",
          DOI: "10.1000/ABC",
        },
      }),
    );
    const ref = await lookupReference(
      { type: "doi", value: "10.1000/a?b#c" },
      fetcher as typeof fetch,
    );
    expect(ref).toMatchObject({
      authors: "Hansen KM, Berg O",
      title: "A trial of splints",
      year: 2020,
      doi: "10.1000/abc",
    });
    const [url, init] = fetcher.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.hostname).toBe("api.crossref.org");
    expect(url.pathname).toBe("/works/10.1000%2Fa%3Fb%23c");
    expect(init.redirect).toBe("error");
  });

  it("maps PubMed summaries", async () => {
    const fetcher = vi.fn(async () =>
      json({
        result: {
          uids: ["99"],
          "99": {
            title: "Jaw pain.",
            authors: [{ name: "Nilsen A", authtype: "Author" }],
            source: "Pain",
            pubdate: "2019 Jan",
            articleids: [{ idtype: "doi", value: "10.1234/PAIN" }],
          },
        },
      }),
    );
    const ref = await lookupReference({ type: "pmid", value: "99" }, fetcher as typeof fetch);
    expect(ref).toMatchObject({
      authors: "Nilsen A",
      year: 2019,
      pmid: "99",
      doi: "10.1234/pain",
      journal: "Pain",
    });
  });

  it("refuses oversized responses", async () => {
    const big = new Response("x".repeat(1024 * 1024 + 1));
    await expect(
      lookupReference({ type: "doi", value: "10.1/x" }, (async () => big) as typeof fetch),
    ).rejects.toThrow(/too large/);
  });

  it("abbreviates long author lists", () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ family: `A${i}`, given: "B" }));
    expect(vancouverAuthors(many)).toBe("A0 B, A1 B, A2 B, A3 B, A4 B, A5 B, et al");
  });
});
