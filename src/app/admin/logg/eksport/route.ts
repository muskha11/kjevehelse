import { csvResponse, toCsv } from "@/lib/csv";
import { audit } from "@/server/audit";
import { staffDownload } from "@/server/api";
import { db } from "@/server/db";
import { auditFiltersFrom, auditWhere } from "@/server/queries/audit-log";

export async function GET(request: Request): Promise<Response> {
  return staffDownload({ action: "audit:read" }, async (user) => {
    const sp = new URL(request.url).searchParams;
    const filters = auditFiltersFrom((k) => sp.get(k) ?? undefined);
    const rows = await db.auditLog.findMany({
      where: auditWhere(filters),
      orderBy: { createdAt: "desc" },
      take: 50_000,
    });
    await audit({
      actor: user,
      action: "export.auditLog",
      targetType: "AuditLog",
      after: { ...filters, rows: rows.length },
    });
    const body = toCsv(
      ["tidspunkt", "handling", "aktor", "maltype", "mal_id", "for", "etter", "ip"],
      rows.map((a) => [
        a.createdAt,
        a.action,
        a.actorEmail,
        a.targetType,
        a.targetId,
        a.before === null ? "" : JSON.stringify(a.before),
        a.after === null ? "" : JSON.stringify(a.after),
        a.ip,
      ]),
    );
    return csvResponse(`aktivitetslogg-${new Date().toISOString().slice(0, 10)}.csv`, body);
  });
}
