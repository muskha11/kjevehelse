import { readJson, userApi } from "@/server/api";
import { abortUpload } from "@/server/media/uploads";
import { mediaIdSchema } from "@/lib/validation/upload";

/** POST { mediaId } → cancels an unfinished upload. */
export const POST = userApi(async ({ request, user }) => {
  await abortUpload(user, mediaIdSchema.parse(await readJson(request)).mediaId);
});
