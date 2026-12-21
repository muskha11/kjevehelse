import { NextResponse } from "next/server";

import { limitRequest } from "@/server/rate-limit";
import { suggest } from "@/server/search/search";

/** GET /api/search/suggest?q=… → [{ title, href }]. Rate limited per IP. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? "";
  if (!(await limitRequest("search")).ok) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const items = await suggest(q);
  return NextResponse.json(items, { headers: { "Cache-Control": "public, max-age=60" } });
}
