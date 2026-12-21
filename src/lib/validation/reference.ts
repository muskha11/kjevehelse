import { z } from "zod";

/** A reference as edited in the article editor and stored per revision. */
export const referenceSchema = z.object({
  key: z.string().regex(/^[a-z0-9_-]{1,40}$/i),
  authors: z.string().trim().min(1).max(1000),
  title: z.string().trim().min(1).max(1000),
  journal: z.string().trim().max(300).optional(),
  year: z.number().int().min(1800).max(2100).optional(),
  volume: z.string().trim().max(40).optional(),
  issue: z.string().trim().max(40).optional(),
  pages: z.string().trim().max(40).optional(),
  doi: z
    .string()
    .trim()
    .regex(/^10\.\d{4,9}\/\S+$/)
    .max(200)
    .optional(),
  pmid: z
    .string()
    .trim()
    .regex(/^\d{1,9}$/)
    .optional(),
  url: z
    .string()
    .trim()
    .max(2048)
    .refine((v) => /^https?:\/\//i.test(v), "Ugyldig lenke")
    .optional(),
});
export type ReferenceInput = z.infer<typeof referenceSchema>;

export type Identifier = { type: "doi"; value: string } | { type: "pmid"; value: string };

/**
 * Accepts what people paste: a bare DOI, a doi.org link, "doi:…", a PMID or a PubMed link.
 * Returns null for anything else, so no free-form URL ever reaches the server-side fetch.
 */
export function parseIdentifier(input: string): Identifier | null {
  const v = input.trim();
  const doi = /^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)?(10\.\d{4,9}\/[^\s"<>]+)$/i.exec(v);
  if (doi?.[1]) return { type: "doi", value: decodeURIComponent(doi[1]).replace(/[.,;]$/, "") };
  const pmid = /^(?:https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/|pmid:?\s*)?(\d{1,9})\/?$/i.exec(v);
  if (pmid?.[1]) return { type: "pmid", value: pmid[1] };
  return null;
}

export const lookupSchema = z.object({ identifier: z.string().min(1).max(300) });
