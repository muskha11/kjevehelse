import { readJson, userApi } from "@/server/api";
import { createUpload } from "@/server/media/uploads";
import { presignSchema } from "@/lib/validation/upload";

/** POST { kind, name, size, contentType } → presigned PUT, or multipart plan. */
export const POST = userApi(async ({ request, user }) =>
  createUpload(user, presignSchema.parse(await readJson(request))),
);
