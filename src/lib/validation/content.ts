import { z } from "zod";

import { slugPattern } from "../slug";

/** Validation for admin-managed content: pages, FAQ, taxonomy. Messages are i18n keys. */

/** Top-level public routes a static page must not shadow. */
export const RESERVED_SLUGS = [
  "admin",
  "api",
  "artikler",
  "dashboard",
  "emne",
  "fagpersoner",
  "kategori",
  "kontakt",
  "kunnskap",
  "sok",
  "sporsmal-og-svar",
  "logg-inn",
  "registrer",
  "glemt-passord",
  "tilbakestill-passord",
  "bekreft-epost",
  "to-faktor",
  "konto-slettet",
  "rss.xml",
  "llms.txt",
  "mcp",
  "sitemap.xml",
  "robots.txt",
] as const;

export const TOPIC_ICON_NAMES = [
  "Activity",
  "Baby",
  "BedDouble",
  "CircleHelp",
  "HandHeart",
  "HeartPulse",
  "Layers",
  "Moon",
  "Siren",
  "Stethoscope",
] as const;

const slug = z
  .string()
  .trim()
  .min(2, "validation.required")
  .max(80, "validation.tooLong")
  .regex(slugPattern, "admin.content.errors.slug");
const optionalText = (max: number) => z.string().trim().max(max, "validation.tooLong");
const sortOrder = z.coerce
  .number()
  .int()
  .min(0, "validation.number")
  .max(9999, "validation.number");

export const pageSchema = z.object({
  pageId: z.string().min(1).max(100),
  title: z.string().trim().min(3, "validation.required").max(160, "validation.tooLong"),
  summary: z.string().trim().min(10, "admin.content.errors.summary").max(400, "validation.tooLong"),
  slug,
  seoTitle: optionalText(70),
  seoDescription: optionalText(170),
  icon: z.union([z.literal(""), z.enum(TOPIC_ICON_NAMES)]),
  sortOrder,
  content: z.string().max(2_000_000, "validation.tooLong"),
  intent: z.enum(["save", "publish"]),
  medicalReview: z.boolean(),
});
export type PageInput = z.infer<typeof pageSchema>;

export const categorySchema = z.object({
  id: z.string().max(100),
  name: z.string().trim().min(2, "validation.required").max(80, "validation.tooLong"),
  slug,
  description: optionalText(400),
  seoTitle: optionalText(70),
  seoDescription: optionalText(170),
  sortOrder,
});

export const tagSchema = z.object({
  id: z.string().max(100),
  name: z.string().trim().min(2, "validation.required").max(60, "validation.tooLong"),
  slug,
  description: optionalText(400),
});

export const faqCategorySchema = z.object({
  id: z.string().max(100),
  name: z.string().trim().min(2, "validation.required").max(80, "validation.tooLong"),
  slug,
  sortOrder,
});

export const faqItemSchema = z.object({
  id: z.string().max(100),
  categoryId: z.string().min(1, "validation.required").max(100),
  question: z.string().trim().min(5, "validation.required").max(300, "validation.tooLong"),
  answer: z.string().max(200_000, "validation.tooLong"),
  published: z.boolean(),
  sortOrder,
});
