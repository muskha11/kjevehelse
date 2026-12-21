import Link from "next/link";
import { getFormatter } from "next-intl/server";

import type { ArticleCardData } from "@/server/queries/home";

export async function ArticleCard({
  article,
  headingLevel = 3,
}: {
  article: ArticleCardData;
  headingLevel?: 2 | 3;
}) {
  const format = await getFormatter();
  const Heading = `h${headingLevel}` as const;
  return (
    <article className="group relative flex h-full flex-col rounded-xl border border-border bg-surface p-6 shadow-soft transition-shadow hover:shadow-md">
      {article.category && (
        <p className="mb-2 text-xs font-semibold tracking-wide text-primary uppercase">
          {article.category.name}
        </p>
      )}
      <Heading className="text-lg leading-snug font-semibold">
        <Link
          href={`/artikler/${article.slug}`}
          className="text-foreground no-underline group-hover:underline after:absolute after:inset-0 after:rounded-xl"
        >
          {article.title}
        </Link>
      </Heading>
      <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{article.summary}</p>
      <p className="mt-auto pt-4 text-xs text-muted-foreground">
        {article.authorName}
        {article.publishedAt && (
          <>
            {" · "}
            <time dateTime={article.publishedAt.toISOString()}>
              {format.dateTime(article.publishedAt, { dateStyle: "medium" })}
            </time>
          </>
        )}
      </p>
    </article>
  );
}
