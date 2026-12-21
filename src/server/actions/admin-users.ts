"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { Role } from "@/generated/prisma/enums";
import type { FormState } from "@/lib/form-state";

import { audit } from "../audit";
import { actionUser } from "../auth/session";
import { TAGS } from "../cache-tags";
import { db } from "../db";
import { authorize } from "../policy";

/** Roles an admin can assign. PENDING_PROFESSIONAL is only reached through registration. */
const ASSIGNABLE = [Role.ADMIN, Role.EDITOR, Role.DENTIST] as const;

const schema = z.object({ userId: z.string().min(1).max(100), role: z.enum(ASSIGNABLE) });

export async function changeRoleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await actionUser();
  authorize(actor, { action: "user:changeRole" });
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: "errors.validation" };
  const { userId, role } = parsed.data;
  if (userId === actor.id) return { status: "error", message: "admin.users.cannotChangeSelf" };

  const target = await db.user.findUnique({
    where: { id: userId },
    select: { role: true, status: true, deletedAt: true, profile: { select: { userId: true } } },
  });
  if (!target || target.deletedAt) return { status: "error", message: "errors.generic" };
  if (target.status !== "APPROVED") return { status: "error", message: "admin.users.approveFirst" };
  if (target.role === role) return { status: "success", message: "admin.users.roleUnchanged" };
  // A dentist role without a profile would leave a professional with no public page to edit.
  if (role === "DENTIST" && !target.profile)
    return { status: "error", message: "admin.users.needsProfile" };

  try {
    await db.$transaction(async (tx) => {
      // Never leave the site without an administrator.
      if (target.role === "ADMIN") {
        const admins = await tx.user.count({
          where: { role: "ADMIN", status: "APPROVED", deletedAt: null },
        });
        if (admins <= 1) throw new LastAdminError();
      }
      await tx.user.update({ where: { id: userId }, data: { role } });
      // Fresh sign-in so a new staff member meets the 2FA requirement before acting.
      await tx.session.deleteMany({ where: { userId } });
      await audit(
        {
          actor,
          action: "user.roleChanged",
          targetType: "user",
          targetId: userId,
          before: { role: target.role },
          after: { role },
        },
        tx,
      );
    });
  } catch (err) {
    if (err instanceof LastAdminError) return { status: "error", message: "admin.users.lastAdmin" };
    throw err;
  }
  revalidateTag(TAGS.professionals, { expire: 0 });
  revalidatePath(`/admin/brukere/${userId}`);
  return { status: "success", message: "admin.users.roleChanged" };
}

class LastAdminError extends Error {}
