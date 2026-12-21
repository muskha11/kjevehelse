import { z } from "zod";

import { userApi } from "@/server/api";
import { isStaff } from "@/server/auth/session";
import { authorize } from "@/server/policy";
import { listMedia } from "@/server/queries/media";

const querySchema = z.object({
  kind: z.enum(["IMAGE", "VIDEO", "CAPTION"]).optional(),
  q: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
  scope: z.enum(["own", "all"]).optional(),
});

/** GET ?kind&q&page&scope → ready media for the editor's picker (own; staff may ask for all). */
export const GET = userApi(async ({ request, user }) => {
  authorize(user, { action: "media:upload" });
  const params = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  return listMedia({
    ownerId: params.scope === "all" && isStaff(user) ? null : user.id,
    kind: params.kind,
    q: params.q,
    page: params.page,
    readyOnly: true,
  });
});
