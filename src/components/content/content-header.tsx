import { getFormatter, getTranslations } from "next-intl/server";
import type * as React from "react";

import { PageActions } from "./page-actions";

/** Title block for topic pages and articles: H1, lead, review/updated line, reading time. */
export async function ContentHeader({
  title,
  lead,
  eyebrow,
  reviewedAt,
  reviewerName,
  updatedAt,
  publishedAt,
  readingMinutes,
  byline,
}: {
  title: string;
  lead?: string;
  eyebrow?: React.ReactNode;
  reviewedAt?: string | null;
  reviewerName?: string | null;
  updatedAt?: string | null;
  /** Shown instead of `updatedAt` for articles that have no review date. */
  publishedAt?: string | null;
  readingMinutes?: number;
  byline?: React.ReactNode;
}) {
  const [t, format] = await Promise.all([getTranslations(), getFormatter()]);
  const dated = (iso: string) => ({
    date: format.dateTime(new Date(iso), { dateStyle: "long" }),
    time: (chunks: React.ReactNode) => <time dateTime={iso}>{chunks}</time>,
  });
  const meta: React.ReactNode[] = [];
  if (reviewedAt) meta.push(<span key="r">{t.rich("content.reviewed", dated(reviewedAt))}</span>);
  else if (publishedAt)
    meta.push(<span key="p">{t.rich("content.published", dated(publishedAt))}</span>);
  else if (updatedAt)
    meta.push(<span key="u">{t.rich("content.lastUpdated", dated(updatedAt))}</span>);
  if (reviewerName)
    meta.push(<span key="by">{t("content.reviewedBy", { name: reviewerName })}</span>);
  if (readingMinutes)
    meta.push(<span key="m">{t("common.minutesRead", { minutes: readingMinutes })}</span>);

  return (
    <header className="mb-8 max-w-3xl">
      {eyebrow && (
        <div className="mb-3 text-sm font-semibold tracking-wide text-primary uppercase">
          {eyebrow}
        </div>
      )}
      <h1 className="text-3xl leading-tight md:text-4xl">{title}</h1>
      {lead && <p className="mt-4 text-xl text-muted-foreground">{lead}</p>}
      {byline && <div className="mt-6">{byline}</div>}
      {meta.length > 0 && (
        <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">{meta}</p>
      )}
      <div className="mt-4">
        <PageActions />
      </div>
    </header>
  );
}
