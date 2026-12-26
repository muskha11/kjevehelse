"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { echoValues, fieldErrorsFrom, type FormState } from "@/lib/form-state";
import { profileSchema } from "@/lib/validation/profile";

import { actionUser } from "../auth/session";
import { log } from "../log";
import { ProfilePhotoError, resolvePendingChanges, updateProfile } from "../professionals/profile";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");

export async function updateProfileAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = echoValues(formData);
  const parsed = profileSchema.safeParse({
    ...Object.fromEntries(
      [
        "name",
        "profession",
        "professionOther",
        "hprNumber",
        "authorization",
        "title",
        "workplace",
        "city",
        "county",
        "bio",
        "education",
        "specialties",
        "yearsExperience",
        "clinicName",
        "clinicAddress",
        "website",
        "bookingUrl",
        "languages",
        "photoId",
      ].map((k) => [k, str(formData, k)]),
    ),
    visible: formData.get("visible") === "on",
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "errors.validation",
      fieldErrors: fieldErrorsFrom(parsed.error),
      values,
    };
  }
  try {
    const actor = await actionUser();
    // Only administrators may name someone else; updateProfile() checks it.
    const userId = str(formData, "userId") || actor.id;
    const { pending } = await updateProfile(actor, userId, parsed.data);
    revalidatePath("/dashboard/profil");
    if (userId !== actor.id) revalidatePath(`/admin/fagpersoner/${userId}`);
    return {
      status: "success",
      message: pending.length ? "profileEditor.savedPending" : "profileEditor.saved",
      values,
    };
  } catch (err) {
    if (err instanceof ProfilePhotoError)
      return { status: "error", message: "profileEditor.photoError", values };
    log.error({ err }, "profile update failed");
    return { status: "error", message: "errors.generic", values };
  }
}

export async function resolvePendingChangesAction(formData: FormData): Promise<void> {
  const userId = z.string().min(1).max(100).parse(formData.get("userId"));
  await resolvePendingChanges(await actionUser(), userId, formData.get("decision") === "approve");
  revalidatePath(`/admin/fagpersoner/${userId}`);
}
