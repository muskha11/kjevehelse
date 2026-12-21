"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { NotFoundError } from "../api";
import { actionUser } from "../auth/session";
import { log } from "../log";
import { deleteMedia, MediaInUseError, updateMediaAlt } from "../media/library";
import { ForbiddenError } from "../policy";

type Result = { ok: true } | { ok: false; error: "inUse" | "forbidden" | "invalid" | "server" };

function fail(err: unknown): Result {
  if (err instanceof MediaInUseError) return { ok: false, error: "inUse" };
  if (err instanceof ForbiddenError || err instanceof NotFoundError)
    return { ok: false, error: "forbidden" };
  if (err instanceof z.ZodError) return { ok: false, error: "invalid" };
  log.error({ err }, "media action failed");
  return { ok: false, error: "server" };
}

const idSchema = z.string().min(1).max(40);

export async function updateMediaAltAction(id: string, alt: string): Promise<Result> {
  try {
    await updateMediaAlt(await actionUser(), idSchema.parse(id), z.string().max(300).parse(alt));
  } catch (err) {
    return fail(err);
  }
  revalidatePath("/dashboard/media");
  return { ok: true };
}

export async function deleteMediaAction(id: string): Promise<Result> {
  try {
    await deleteMedia(await actionUser(), idSchema.parse(id));
  } catch (err) {
    return fail(err);
  }
  revalidatePath("/dashboard/media");
  return { ok: true };
}
