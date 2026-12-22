import { NextResponse } from "next/server";

import { exportAccountData } from "@/server/account/gdpr";
import { audit } from "@/server/audit";
import { getCurrentUser } from "@/server/auth/session";
import { limitRequest } from "@/server/rate-limit";

/** Downloads everything stored about the signed-in account as JSON (GDPR Art. 15 and 20). */
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!(await limitRequest("accountExport", user.id)).ok) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const data = await exportAccountData(user.id);
  await audit({ actor: user, action: "account.exported", targetType: "user", targetId: user.id });
  const body = JSON.stringify(
    data,
    (_key, value: unknown) => (typeof value === "bigint" ? Number(value) : value),
    2,
  );
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="kjevehelse-mine-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
