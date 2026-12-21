import { readJson, userApi } from "@/server/api";
import { presignParts } from "@/server/media/uploads";
import { partsSchema } from "@/lib/validation/upload";

/** POST { mediaId, partNumbers } → presigned URLs for multipart parts. */
export const POST = userApi(async ({ request, user }) => {
  const { mediaId, partNumbers } = partsSchema.parse(await readJson(request));
  return presignParts(user, mediaId, partNumbers);
});
