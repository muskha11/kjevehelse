import { readJson, userApi } from "@/server/api";
import { completeUpload } from "@/server/media/uploads";
import { completeSchema } from "@/lib/validation/upload";

/** POST { mediaId, parts? } → verifies the stored file and queues the pipeline. */
export const POST = userApi(async ({ request, user }) =>
  completeUpload(user, completeSchema.parse(await readJson(request, 1024 * 1024))),
);
