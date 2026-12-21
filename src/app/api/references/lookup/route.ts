import { NextResponse } from "next/server";

import { lookupSchema, parseIdentifier } from "@/lib/validation/reference";
import { readJson, userApi } from "@/server/api";
import { log } from "@/server/log";
import { authorize } from "@/server/policy";
import { limitRequest, RateLimitError } from "@/server/rate-limit";
import { LookupNotFound, lookupReference } from "@/server/references/lookup";

/** POST { identifier } → reference metadata from Crossref (DOI) or PubMed (PMID). */
export const POST = userApi(async ({ request, user }) => {
  authorize(user, { action: "article:create" });
  const { identifier } = lookupSchema.parse(await readJson(request));
  const id = parseIdentifier(identifier);
  if (!id) return NextResponse.json({ error: "identifier" }, { status: 400 });
  const limit = await limitRequest("referenceLookup", user.id);
  if (!limit.ok) throw new RateLimitError(limit.resetAt);
  try {
    return { reference: await lookupReference(id) };
  } catch (err) {
    if (err instanceof LookupNotFound) return { reference: null };
    log.warn({ err, type: id.type }, "reference lookup failed");
    return { reference: null, error: "unavailable" };
  }
});
