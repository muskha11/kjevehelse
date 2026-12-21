import "server-only";

import { db } from "../db";
import { publicArticleWhere } from "./articles";
import { publicProfileWhere } from "./professionals";

/** Everything indexable, with last-modified dates. */
export async function getSitemapEntries() {
  const [pages, articles, profiles, categories, tags] = await Promise.all([
    db.page.findMany({
      where: { status: "PUBLISHED" },
      select: { slug: true, kind: true, updatedAt: true },
    }),
    db.article.findMany({
      where: publicArticleWhere,
      select: { slug: true, updatedAt: true, medicallyReviewedAt: true },
    }),
    db.professionalProfile.findMany({
      where: publicProfileWhere,
      select: { slug: true, updatedAt: true },
    }),
    db.category.findMany({
      where: { articles: { some: publicArticleWhere } },
      select: { slug: true, updatedAt: true },
    }),
    db.tag.findMany({
      where: { articles: { some: { article: publicArticleWhere } } },
      select: { slug: true, createdAt: true },
    }),
  ]);
  return { pages, articles, profiles, categories, tags };
}
