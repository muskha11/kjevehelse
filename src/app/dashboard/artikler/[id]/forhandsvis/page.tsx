import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { ContentHeader } from "@/components/content/content-header";
import { HealthDisclaimer } from "@/components/content/health-disclaimer";
import { ReferenceList } from "@/components/content/reference-list";
import { RichText } from "@/components/rich-text/rich-text";
import { Callout } from "@/components/ui/callout";
import {
  citationOrder,
  docToPlainText,
  readingMinutes,
  referencedMediaIds,
  wordCount,
} from "@/lib/editor/analyze";
import { numberReferences } from "@/lib/references";
import { dynamicRoute } from "@/lib/route";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { can } from "@/server/policy";
import { readDoc } from "@/server/queries/doc";
import { getMediaMap } from "@/server/queries/media";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("editor");
  return { title: t("preview"), robots: { index: false, follow: false } };
}

/** Renders the current draft exactly as the public article page would (author and staff only). */
export default async function PreviewPage({
  params,
}: PageProps<"/dashboard/artikler/[id]/forhandsvis">) {
  const { id } = await params;
  const user = await requireUser(`/dashboard/artikler/${id}/forhandsvis`);
  const article = await db.article.findUnique({
    where: { id },
    include: {
      draftRevision: { include: { references: true } },
      publishedRevision: { include: { references: true } },
      author: { select: { name: true } },
    },
  });
  if (!article || !can(user, { action: "article:read", resource: article })) notFound();
  const rev = article.draftRevision ?? article.publishedRevision;
  if (!rev) notFound();

  const content = readDoc(rev.content, `preview:${rev.id}`);
  const order = citationOrder(content);
  const references = numberReferences(order, rev.references);
  const cited = new Set(order);
  const citations = new Map(
    references.filter((r) => cited.has(r.key)).map((r) => [r.key, r.number]),
  );
  const [media, t, tc] = await Promise.all([
    getMediaMap(referencedMediaIds(content)),
    getTranslations("editor"),
    getTranslations(),
  ]);

  return (
    <div className="mx-auto max-w-3xl">
      <Callout variant="warning" label={tc("content.callout.warning")} className="mb-6">
        {t("previewBanner")}{" "}
        <Link href={dynamicRoute(`/dashboard/artikler/${id}`)}>{t("previewBack")}</Link>
      </Callout>
      <article>
        <ContentHeader
          title={rev.title || "—"}
          lead={rev.summary}
          readingMinutes={readingMinutes(wordCount(docToPlainText(content)))}
          byline={article.author.name}
        />
        <RichText doc={content} media={media} citations={citations} />
        {rev.disclosure && <p className="mt-8 text-sm text-muted-foreground">{rev.disclosure}</p>}
        <ReferenceList references={references} cited={cited} />
        <HealthDisclaimer />
      </article>
    </div>
  );
}
