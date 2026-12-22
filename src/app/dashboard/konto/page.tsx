import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { DataSection } from "@/components/account/data-section";
import { PasswordSection } from "@/components/account/password-section";
import { SessionsSection } from "@/components/account/sessions-section";
import { TwoFactorSection } from "@/components/account/two-factor-section";
import { PageHeader } from "@/components/app/app-shell";
import { describeUserAgent } from "@/lib/user-agent";
import { getSession, isStaff, requireUser } from "@/server/auth/session";
import { db } from "@/server/db";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: t("title") };
}

const NOTICES = {
  passord: "passwordChanged",
  "tofaktor-pa": "twoFactorEnabled",
  "tofaktor-av": "twoFactorDisabled",
} as const;

export default async function AccountPage({ searchParams }: PageProps<"/dashboard/konto">) {
  const user = await requireUser("/dashboard/konto");
  const [sp, t, format, session] = await Promise.all([
    searchParams,
    getTranslations("account"),
    getFormatter(),
    getSession(),
  ]);
  const sessions = await db.session.findMany({
    where: { userId: user.id, expiresAt: { gt: new Date() } },
    orderBy: { updatedAt: "desc" },
    select: { id: true, userAgent: true, createdAt: true, updatedAt: true },
  });

  return (
    <>
      <PageHeader title={t("title")} />
      {typeof sp.endret === "string" && sp.endret in NOTICES && (
        <p
          role="status"
          className="mb-8 rounded-lg border border-tip-border bg-tip p-4 text-tip-foreground"
        >
          {t(NOTICES[sp.endret as keyof typeof NOTICES])}
        </p>
      )}
      {sp.krav === "2fa" && !user.twoFactorEnabled && (
        <p
          role="alert"
          className="mb-8 rounded-lg border border-warning-border bg-warning p-4 text-warning-foreground"
        >
          {t("twoFactorRequired")}
        </p>
      )}
      <div className="max-w-3xl space-y-12">
        <TwoFactorSection enabled={user.twoFactorEnabled} canDisable={!isStaff(user)} />
        <PasswordSection />
        <SessionsSection
          sessions={sessions.map((s) => ({
            id: s.id,
            device: describeUserAgent(s.userAgent, t("unknownDevice")),
            signedIn: format.dateTime(s.createdAt, { dateStyle: "medium", timeStyle: "short" }),
            lastActive: format.dateTime(s.updatedAt, { dateStyle: "medium", timeStyle: "short" }),
            current: s.id === session?.session.id,
          }))}
        />
        <DataSection canDelete={!isStaff(user)} />
      </div>
    </>
  );
}
