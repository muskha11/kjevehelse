import { NotFoundError, userApi } from "@/server/api";
import { can } from "@/server/policy";
import { getMediaForOwner } from "@/server/queries/media";

/** GET → status and preview of one media item (owner or staff), polled while processing. */
export const GET = userApi<RouteContext<"/api/media/[id]">>(async ({ user, ctx }) => {
  const { id } = await ctx.params;
  const media = await getMediaForOwner(id);
  if (!media || !can(user, { action: "media:read", resource: { ownerId: media.ownerId } })) {
    throw new NotFoundError();
  }
  return media;
});
