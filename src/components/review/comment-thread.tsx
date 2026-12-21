import { getFormatter, getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { getReviewComments } from "@/server/queries/review";

import { CommentForm } from "./comment-form";

/** Review conversation between author and editors, shown on both sides. */
export async function CommentThread({
  articleId,
  headingLevel = 2,
}: {
  articleId: string;
  headingLevel?: 2 | 3;
}) {
  const [comments, t, format] = await Promise.all([
    getReviewComments(articleId),
    getTranslations("admin.review"),
    getFormatter(),
  ]);
  const H = `h${headingLevel}` as const;
  return (
    <section aria-labelledby="review-comments" className="space-y-4">
      <div>
        <H id="review-comments" className="text-lg">
          {t("comments")}
        </H>
        <p className="text-sm text-muted-foreground">{t("commentsHint")}</p>
      </div>
      {comments.length === 0 ? (
        <p className="text-muted-foreground">{t("noComments")}</p>
      ) : (
        <ol className="space-y-3">
          {comments.map((c) => (
            <li key={c.id} className="rounded-lg border border-border p-4">
              <p className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold">{c.author.name}</span>
                {(c.author.role === "ADMIN" || c.author.role === "EDITOR") && (
                  <Badge variant="primary">{t("staff")}</Badge>
                )}
                <time dateTime={c.createdAt.toISOString()} className="text-muted-foreground">
                  {format.dateTime(c.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                </time>
              </p>
              <p className="whitespace-pre-line">{c.body}</p>
            </li>
          ))}
        </ol>
      )}
      <CommentForm articleId={articleId} />
    </section>
  );
}
