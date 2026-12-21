import { z } from "zod";

import { referenceSchema } from "./reference";

export const ARTICLE_LIMITS = {
  title: 160,
  summary: 400,
  disclosure: 2000,
  tags: 10,
  references: 200,
} as const;

/** One autosave of the editor. `content` is validated separately with the rich-text schema. */
export const draftSchema = z.object({
  articleId: z.string().min(1).max(40),
  /** updatedAt of the revision the editor loaded; a mismatch means another tab saved in between. */
  expectedUpdatedAt: z.string().min(1).max(40),
  title: z.string().max(ARTICLE_LIMITS.title),
  summary: z.string().max(ARTICLE_LIMITS.summary),
  categoryId: z.string().max(40).nullable(),
  tagIds: z.array(z.string().max(40)).max(ARTICLE_LIMITS.tags),
  content: z.unknown(),
  references: z
    .array(referenceSchema)
    .max(ARTICLE_LIMITS.references)
    .refine(
      (refs) => new Set(refs.map((r) => r.key)).size === refs.length,
      "Duplicate reference keys",
    ),
  disclosure: z.string().max(ARTICLE_LIMITS.disclosure),
  rightsConfirmed: z.boolean(),
  consentConfirmed: z.boolean(),
});
export type DraftInput = z.infer<typeof draftSchema>;
