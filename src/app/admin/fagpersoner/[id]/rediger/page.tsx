import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/app-shell";
import { ProfileForm } from "@/components/profile/profile-form";
import { dynamicRoute } from "@/lib/route";
import { requireStaff } from "@/server/auth/session";
import { db } from "@/server/db";
import { profileFormValues } from "@/server/professionals/profile";
import { getMediaForOwner } from "@/server/queries/media";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.professionals");
  return { title: t("editProfile") };
}

export default async function EditProfessionalPage({
  params,
}: PageProps<"/admin/fagpersoner/[id]/rediger">) {
  await requireStaff({ action: "profile:approve" });
  const { id } = await params;
  const user = await db.user.findUnique({
    where: { id },
    select: { id: true, name: true, deletedAt: true, profile: true },
  });
  if (!user?.profile || user.deletedAt) notFound();
  const [t, photo] = await Promise.all([
    getTranslations("admin.professionals"),
    user.profile.photoId ? getMediaForOwner(user.profile.photoId) : null,
  ]);
  return (
    <>
      <Link href={dynamicRoute(`/admin/fagpersoner/${id}`)} className="mb-4 inline-block text-sm">
        ← {t("backToProfile")}
      </Link>
      <PageHeader title={t("editProfileFor", { name: user.name })} />
      <ProfileForm
        userId={user.id}
        initial={profileFormValues(user, user.profile)}
        photoUrl={photo?.preview?.kind === "IMAGE" ? photo.preview.src : null}
        hint={t("editHint")}
      />
    </>
  );
}
