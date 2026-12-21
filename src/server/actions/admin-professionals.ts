"use server";

import { revalidateTag } from "next/cache";
import { z } from "zod";

import { env } from "@/env";
import { fieldErrorsFrom, type FormState } from "@/lib/form-state";
import { reasonSchema } from "@/lib/validation/auth";

import { audit } from "../audit";
import { actionUser } from "../auth/session";
import { TAGS } from "../cache-tags";
import { db } from "../db";
import { emails } from "../mail/messages";
import { sendEmailInBackground } from "../mail/send";
import { notify } from "../notifications";
import { authorize } from "../policy";

const idSchema = z.string().min(1).max(100);

async function loadTarget(formData: FormData) {
  const actor = await actionUser();
  authorize(actor, { action: "profile:approve" });
  const id = idSchema.parse(formData.get("userId"));
  if (id === actor.id)
    return { actor, target: null, error: "admin.professionals.cannotTargetSelf" as const };
  const target = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      emailVerified: true,
      deletedAt: true,
    },
  });
  if (!target || target.deletedAt) return { actor, target: null, error: "errors.generic" as const };
  return { actor, target, error: null };
}

export async function approveProfessionalAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { actor, target, error } = await loadTarget(formData);
  if (!target) return { status: "error", message: error };
  if (!target.emailVerified)
    return { status: "error", message: "admin.professionals.notVerifiedYet" };
  if (target.role !== "PENDING_PROFESSIONAL" && target.role !== "DENTIST")
    return { status: "error", message: "errors.generic" };

  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: target.id },
      data: { role: "DENTIST", status: "APPROVED", statusReason: null },
    });
    await tx.professionalProfile.update({ where: { userId: target.id }, data: { visible: true } });
    await audit(
      {
        actor,
        action: "professional.approved",
        targetType: "user",
        targetId: target.id,
        before: { role: target.role, status: target.status },
        after: { role: "DENTIST", status: "APPROVED" },
      },
      tx,
    );
  });
  await notify(target.id, "accountApproved", {}, "/dashboard");
  sendEmailInBackground(
    target.email,
    emails.approved(target.name, `${env.APP_URL}/dashboard`),
    "approved",
  );
  revalidateTag(TAGS.professionals, { expire: 0 });
  return { status: "success", message: "admin.professionals.approved" };
}

async function setBlocked(
  formData: FormData,
  status: "REJECTED" | "SUSPENDED",
): Promise<FormState> {
  const { actor, target, error } = await loadTarget(formData);
  if (!target) return { status: "error", message: error };
  const reason = reasonSchema.safeParse(formData.get("reason"));
  if (!reason.success)
    return {
      status: "error",
      fieldErrors: { reason: fieldErrorsFrom(reason.error)._form ?? "validation.required" },
    };

  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: target.id }, data: { status, statusReason: reason.data } });
    await tx.session.deleteMany({ where: { userId: target.id } });
    await audit(
      {
        actor,
        action: status === "REJECTED" ? "professional.rejected" : "user.suspended",
        targetType: "user",
        targetId: target.id,
        before: { status: target.status },
        after: { status, reason: reason.data },
      },
      tx,
    );
  });
  const content =
    status === "REJECTED"
      ? emails.rejected(target.name, reason.data)
      : emails.suspended(target.name, reason.data);
  sendEmailInBackground(target.email, content, status.toLowerCase());
  revalidateTag(TAGS.professionals, { expire: 0 });
  return {
    status: "success",
    message:
      status === "REJECTED" ? "admin.professionals.rejected" : "admin.professionals.suspended",
  };
}

export async function rejectProfessionalAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return setBlocked(formData, "REJECTED");
}

export async function suspendUserAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return setBlocked(formData, "SUSPENDED");
}

export async function reactivateUserAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { actor, target, error } = await loadTarget(formData);
  if (!target) return { status: "error", message: error };
  const status = target.role === "PENDING_PROFESSIONAL" ? "PENDING" : "APPROVED";
  await db.user.update({ where: { id: target.id }, data: { status, statusReason: null } });
  await audit({
    actor,
    action: "user.reactivated",
    targetType: "user",
    targetId: target.id,
    before: { status: target.status },
    after: { status },
  });
  sendEmailInBackground(
    target.email,
    emails.reactivated(target.name, `${env.APP_URL}/logg-inn`),
    "reactivated",
  );
  revalidateTag(TAGS.professionals, { expire: 0 });
  return { status: "success", message: "admin.professionals.reactivated" };
}
