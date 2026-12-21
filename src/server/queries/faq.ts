import "server-only";

import { unstable_cache } from "next/cache";

import type { DocNode } from "@/lib/editor/schema";

import { TAGS } from "../cache-tags";
import { db } from "../db";
import { readDoc } from "./doc";

export type FaqSection = {
  slug: string;
  name: string;
  items: { id: string; question: string; answer: DocNode; answerText: string }[];
};

export const getFaq = unstable_cache(
  async (): Promise<FaqSection[]> => {
    const categories = await db.faqCategory.findMany({
      orderBy: { sortOrder: "asc" },
      include: { items: { where: { published: true }, orderBy: { sortOrder: "asc" } } },
    });
    return categories
      .filter((c) => c.items.length > 0)
      .map((c) => ({
        slug: c.slug,
        name: c.name,
        items: c.items.map((i) => ({
          id: i.id,
          question: i.question,
          answer: readDoc(i.answer, `faq:${i.id}`, true),
          answerText: i.answerText,
        })),
      }));
  },
  ["faq-all"],
  { tags: [TAGS.faq], revalidate: 3600 },
);

export const getFaqTeaser = unstable_cache(
  async (limit: number) =>
    db.faqItem.findMany({
      where: { published: true },
      orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }],
      take: limit,
      select: { id: true, question: true, answerText: true },
    }),
  ["faq-teaser"],
  { tags: [TAGS.faq], revalidate: 3600 },
);
