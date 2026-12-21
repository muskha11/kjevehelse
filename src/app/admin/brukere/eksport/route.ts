import { csvResponse, toCsv } from "@/lib/csv";
import { oneOf, param } from "@/lib/search-params";
import { audit } from "@/server/audit";
import { staffDownload } from "@/server/api";
import { db } from "@/server/db";
import { USER_FILTERS, userFilterWhere, userRowSelect } from "@/server/queries/admin-users";

export async function GET(request: Request): Promise<Response> {
  return staffDownload({ action: "user:manage" }, async (user) => {
    const sp = new URL(request.url).searchParams;
    const filter = oneOf(sp.get("rolle") ?? undefined, USER_FILTERS, "all");
    const q = param(sp.get("q") ?? undefined);
    const rows = await db.user.findMany({
      where: userFilterWhere(filter, q),
      orderBy: { createdAt: "desc" },
      take: 10_000,
      select: userRowSelect,
    });
    // Exports contain personal data, so each one is logged.
    await audit({
      actor: user,
      action: "export.users",
      targetType: "user",
      after: { filter, q, rows: rows.length },
    });
    const body = toCsv(
      [
        "id",
        "navn",
        "e_post",
        "rolle",
        "status",
        "e_post_bekreftet",
        "to_faktor",
        "artikler",
        "sist_aktiv",
        "opprettet",
      ],
      rows.map((u) => [
        u.id,
        u.name,
        u.email,
        u.role,
        u.status,
        u.emailVerified ? "ja" : "nei",
        u.twoFactorEnabled ? "ja" : "nei",
        u._count.articles,
        u.sessions[0]?.updatedAt,
        u.createdAt,
      ]),
    );
    return csvResponse(`brukere-${new Date().toISOString().slice(0, 10)}.csv`, body);
  });
}
