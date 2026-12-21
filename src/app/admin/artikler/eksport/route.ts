import { toCsv, csvResponse } from "@/lib/csv";
import { oneOf, param } from "@/lib/search-params";
import { audit } from "@/server/audit";
import { staffDownload } from "@/server/api";
import { db } from "@/server/db";
import { ARTICLE_FILTERS, articleFilterWhere, articleRowSelect } from "@/server/queries/review";

export async function GET(request: Request): Promise<Response> {
  return staffDownload({ action: "article:review" }, async (user) => {
    const sp = new URL(request.url).searchParams;
    const filter = oneOf(sp.get("status") ?? undefined, ARTICLE_FILTERS, "all");
    const q = param(sp.get("q") ?? undefined);
    const rows = await db.article.findMany({
      where: articleFilterWhere(filter, q),
      orderBy: { updatedAt: "desc" },
      take: 10_000,
      select: { ...articleRowSelect, viewCount: true, helpfulYes: true, helpfulNo: true },
    });
    await audit({
      actor: user,
      action: "export.articles",
      targetType: "Article",
      after: { filter, q, rows: rows.length },
    });
    const body = toCsv(
      [
        "id",
        "tittel",
        "forfatter",
        "kategori",
        "status",
        "fremhevet",
        "publisert",
        "planlagt",
        "sist_endret",
        "visninger",
        "nyttig_ja",
        "nyttig_nei",
        "adresse",
      ],
      rows.map((a) => [
        a.id,
        a.draftRevision?.title || a.publishedRevision?.title || "",
        a.author.name,
        a.category?.name,
        a.status,
        a.featured ? "ja" : "nei",
        a.publishedAt,
        a.scheduledAt,
        a.updatedAt,
        a.viewCount,
        a.helpfulYes,
        a.helpfulNo,
        a.publishedRevisionId ? `/artikler/${a.slug}` : "",
      ]),
    );
    return csvResponse(`artikler-${new Date().toISOString().slice(0, 10)}.csv`, body);
  });
}
