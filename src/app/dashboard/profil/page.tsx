import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { ProfileForm } from "@/components/profile/profile-form";
import { Callout } from "@/components/ui/callout";
import { CREDENTIAL_FIELDS, type CredentialField } from "@/lib/validation/profile";
import { dynamicRoute } from "@/lib/route";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { authorize, can } from "@/server/policy";
import { profileFormValues } from "@/server/professionals/profile";
import { getMediaForOwner } from "@/server/queries/media";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("profileEditor");
  return { title: t("title") };
}

export default async function ProfilePage() {
  const user = await requireUser("/dashboard/profil");
  authorize(user, { action: "profile:update", resource: { userId: user.id } });
  const [p, t, tc] = await Promise.all([
    db.professionalProfile.findUnique({ where: { userId: user.id } }),
    getTranslations("profileEditor"),
    getTranslations(),
  ]);
  const photo = p?.photoId ? await getMediaForOwner(p.photoId) : null;
  const pending = Object.keys((p?.pendingChanges as Record<string, string> | null) ?? {}).filter(
    (k): k is CredentialField => (CREDENTIAL_FIELDS as readonly string[]).includes(k),
  );

  const isApprover = can(user, { action: "profile:approve" });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl">{t("title")}</h1>
        <p className="mt-2 max-w-prose text-muted-foreground">{t("lead")}</p>
        {p && user.status === "APPROVED" && p.visible && (
          <Link href={dynamicRoute(`/fagpersoner/${p.slug}`)} className="mt-2 inline-block">
            {t("viewPublic")}
          </Link>
        )}
      </div>
      {pending.length > 0 && (
        <Callout variant="info" label={tc("content.callout.info")}>
          {t("pendingNotice", { fields: pending.map((f) => t(`fields.${f}`)).join(", ") })}
        </Callout>
      )}
      <ProfileForm
        initial={profileFormValues(user, p)}
        hint={t(isApprover ? "credentialsHintAdmin" : "credentialsHint")}
        photoUrl={photo?.preview?.kind === "IMAGE" ? photo.preview.src : null}
      />
    </div>
  );
}
