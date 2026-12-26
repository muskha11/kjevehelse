import "server-only";

import { revalidateTag } from "next/cache";

import { Prisma, type ProfessionalProfile } from "@/generated/prisma/client";
import type { Profession } from "@/generated/prisma/enums";
import { inlineText } from "@/lib/editor/analyze";
import { type DocNode, parseDoc, shortDocSchema } from "@/lib/editor/schema";
import { slugify } from "@/lib/slug";
import {
  CREDENTIAL_FIELDS,
  type CredentialField,
  type ProfileFormValues,
  type ProfileInput,
  splitList,
} from "@/lib/validation/profile";

import { NotFoundError } from "../api";
import { audit } from "../audit";
import type { SessionUser } from "../auth/session";
import { TAGS } from "../cache-tags";
import { db } from "../db";
import { notify, notifyAdmins } from "../notifications";
import { authorize, can } from "../policy";

export class ProfilePhotoError extends Error {}

/** Plain text with blank lines between paragraphs → restricted rich-text document. */
export function bioToDoc(text: string): DocNode | null {
  const paragraphs = text
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length === 0) return null;
  return parseDoc(
    {
      type: "doc",
      content: paragraphs.map((p) => ({
        type: "paragraph",
        content: p
          .split("\n")
          .flatMap((line, i) => [
            ...(i > 0 ? [{ type: "hardBreak" }] : []),
            ...(line ? [{ type: "text", text: line }] : []),
          ]),
      })),
    },
    shortDocSchema,
  );
}

export function docToBio(value: unknown): string {
  try {
    const doc = parseDoc(value, shortDocSchema);
    return doc.content
      .map((b) =>
        "content" in b && Array.isArray(b.content) ? inlineText(b.content as never) : "",
      )
      .filter(Boolean)
      .join("\n\n");
  } catch {
    return "";
  }
}

/** Current values for the profile form (`p` is null before the first save). */
export function profileFormValues(
  user: { name: string },
  p: ProfessionalProfile | null,
): ProfileFormValues {
  return {
    name: user.name,
    profession: p?.profession ?? "",
    professionOther: p?.professionOther ?? "",
    hprNumber: p?.hprNumber ?? "",
    authorization: p?.authorization ?? "",
    title: p?.title ?? "",
    workplace: p?.workplace ?? "",
    city: p?.city ?? "",
    county: p?.county ?? "",
    bio: p?.bio ? docToBio(p.bio) : "",
    education: p?.education ?? "",
    specialties: p?.specialties.join(", ") ?? "",
    yearsExperience: p?.yearsExperience?.toString() ?? "",
    clinicName: p?.clinicName ?? "",
    clinicAddress: p?.clinicAddress ?? "",
    website: p?.website ?? "",
    bookingUrl: p?.bookingUrl ?? "",
    languages: p?.languages.join(", ") ?? "",
    photoId: p?.photoId ?? "",
    visible: p?.visible ?? true,
  };
}

type Credentials = Record<CredentialField, string>;

const credentialsOf = (
  user: { name: string },
  p: {
    profession: string;
    professionOther: string | null;
    hprNumber: string | null;
    authorization: string | null;
    title: string | null;
  } | null,
): Credentials => ({
  name: user.name,
  profession: p?.profession ?? "",
  professionOther: p?.professionOther ?? "",
  hprNumber: p?.hprNumber ?? "",
  authorization: p?.authorization ?? "",
  title: p?.title ?? "",
});

function credentialData(c: Credentials) {
  return {
    profession: c.profession as Profession, // validated against PROFESSIONS by profileSchema
    professionOther: c.professionOther || null,
    hprNumber: c.hprNumber || null,
    authorization: c.authorization || null,
    title: c.title || null,
  };
}

async function uniqueSlug(name: string, userId: string) {
  const base = slugify(name) || "fagperson";
  for (let i = 1; i < 50; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const taken = await db.professionalProfile.findUnique({
      where: { slug },
      select: { userId: true },
    });
    if (!taken || taken.userId === userId) return slug;
  }
  return `${base}-${userId.slice(0, 6)}`;
}

/**
 * Saves a profile: the user's own, or anyone's for an administrator. Returns which credential
 * fields now wait for approval. Approved users' credential changes go to `pendingChanges`, unless
 * an administrator makes them (docs/DECISIONS.md D39); everything else is live at once.
 */
export async function updateProfile(
  actor: SessionUser,
  userId: string,
  input: ProfileInput,
): Promise<{ pending: CredentialField[] }> {
  authorize(actor, { action: "profile:update", resource: { userId } });
  const own = userId === actor.id;
  const isApprover = can(actor, { action: "profile:approve" });
  const user = own
    ? actor
    : await db.user.findFirst({
        where: { id: userId, deletedAt: null },
        select: { id: true, name: true, status: true },
      });
  const profile = await db.professionalProfile.findUnique({ where: { userId } });
  // Only the person can create their profile: that is also when they accept the terms.
  if (!user || (!own && !profile)) throw new NotFoundError();

  if (input.photoId) {
    const photo = await db.media.findUnique({
      where: { id: input.photoId },
      select: { ownerId: true, kind: true, status: true },
    });
    const allowed =
      input.photoId === profile?.photoId ||
      photo?.ownerId === user.id ||
      photo?.ownerId === actor.id;
    if (!photo || !allowed || photo.kind !== "IMAGE" || photo.status !== "READY")
      throw new ProfilePhotoError();
  }

  const current = credentialsOf(user, profile);
  const wanted: Credentials = {
    name: input.name,
    profession: input.profession,
    professionOther: input.profession === "ANNET" ? input.professionOther : "",
    hprNumber: input.hprNumber,
    authorization: input.authorization,
    title: input.title,
  };
  const changed = CREDENTIAL_FIELDS.filter((f) => current[f] !== wanted[f]);
  const needsApproval =
    !isApprover && user.status === "APPROVED" && profile !== null && changed.length > 0;
  // An administrator's own older requests are settled by what they save now.
  const settle = own && isApprover;

  const open = {
    workplace: input.workplace,
    city: input.city,
    county: input.county || null,
    bio: (bioToDoc(input.bio) ?? undefined) as Prisma.InputJsonValue | undefined,
    education: input.education || null,
    specialties: splitList(input.specialties),
    yearsExperience: input.yearsExperience === "" ? null : input.yearsExperience,
    clinicName: input.clinicName || null,
    clinicAddress: input.clinicAddress || null,
    website: input.website || null,
    bookingUrl: input.bookingUrl || null,
    languages: splitList(input.languages),
    visible: input.visible,
    photoId: input.photoId || null,
  };

  await db.$transaction(async (tx) => {
    if (!profile) {
      // Staff who write articles get a profile the first time they save one.
      await tx.professionalProfile.create({
        data: {
          userId: user.id,
          slug: await uniqueSlug(input.name, user.id),
          termsAcceptedAt: new Date(),
          ...credentialData(wanted),
          ...open,
          bio: open.bio ?? undefined,
        },
      });
      if (user.name !== wanted.name)
        await tx.user.update({ where: { id: user.id }, data: { name: wanted.name } });
      return;
    }
    await tx.professionalProfile.update({
      where: { userId: user.id },
      data: {
        ...open,
        bio: open.bio ?? Prisma.DbNull,
        ...(needsApproval
          ? {
              pendingChanges: Object.fromEntries(changed.map((f) => [f, wanted[f]])),
              reviewState: "CHANGES_PENDING",
            }
          : credentialData(wanted)),
        ...(settle ? { pendingChanges: Prisma.DbNull, reviewState: "APPROVED" as const } : {}),
      },
    });
    if (!needsApproval && user.name !== wanted.name) {
      await tx.user.update({ where: { id: user.id }, data: { name: wanted.name } });
    }
    await audit(
      {
        actor,
        action: needsApproval ? "profile.changesRequested" : "profile.update",
        targetType: "ProfessionalProfile",
        targetId: user.id,
        before:
          !needsApproval && changed.length > 0
            ? Object.fromEntries(changed.map((f) => [f, current[f]]))
            : undefined,
        after: needsApproval
          ? { pending: changed }
          : changed.length > 0
            ? Object.fromEntries(changed.map((f) => [f, wanted[f]]))
            : undefined,
      },
      tx,
    );
  });

  if (needsApproval) {
    await notifyAdmins(
      "profileChangesPending",
      { name: user.name },
      `/admin/fagpersoner/${user.id}`,
    );
  }
  if (!own) await notify(user.id, "profileEditedByAdmin", {}, "/dashboard/profil");
  revalidateTag(TAGS.professionals, { expire: 0 });
  // The name and title are shown on the person's articles too.
  if (changed.length > 0 && !needsApproval) revalidateTag(TAGS.articles, { expire: 0 });
  return { pending: needsApproval ? changed : [] };
}

/** Admin: apply or discard credential changes waiting in `pendingChanges`. */
export async function resolvePendingChanges(admin: SessionUser, userId: string, approve: boolean) {
  authorize(admin, { action: "profile:approve" });
  const profile = await db.professionalProfile.findUnique({
    where: { userId },
    include: { user: { select: { name: true } } },
  });
  if (!profile?.pendingChanges) return;
  const pending = profile.pendingChanges as Partial<Credentials>;
  const merged = { ...credentialsOf(profile.user, profile), ...pending };
  await db.$transaction(async (tx) => {
    await tx.professionalProfile.update({
      where: { userId },
      data: {
        pendingChanges: Prisma.DbNull,
        reviewState: "APPROVED",
        ...(approve ? credentialData(merged) : {}),
      },
    });
    if (approve && pending.name)
      await tx.user.update({ where: { id: userId }, data: { name: pending.name } });
    await audit(
      {
        actor: admin,
        action: approve ? "profile.changesApproved" : "profile.changesRejected",
        targetType: "ProfessionalProfile",
        targetId: userId,
        after: pending,
      },
      tx,
    );
  });
  await notify(
    userId,
    approve ? "profileChangesApproved" : "profileChangesRejected",
    {},
    "/dashboard/profil",
  );
  revalidateTag(TAGS.professionals, { expire: 0 });
}
