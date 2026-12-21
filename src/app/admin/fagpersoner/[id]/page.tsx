import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { ProfessionalActions } from "@/components/admin/professional-actions";
import { PageHeader } from "@/components/app/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { requireStaff } from "@/server/auth/session";
import { db } from "@/server/db";
import { signedPrivateUrl } from "@/server/storage/s3";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.professionals");
  return { title: t("details") };
}

export default async function ProfessionalDetailPage({
  params,
}: PageProps<"/admin/fagpersoner/[id]">) {
  await requireStaff({ action: "profile:approve" });
  const { id } = await params;
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
      statusReason: true,
      emailVerified: true,
      createdAt: true,
      deletedAt: true,
      profile: {
        include: {
          documents: {
            include: { media: { select: { status: true, originalKey: true, originalName: true } } },
          },
        },
      },
    },
  });
  if (!user || !user.profile || user.deletedAt) notFound();

  const [t, tStatus, tProf, format] = await Promise.all([
    getTranslations("admin.professionals"),
    getTranslations("admin.status"),
    getTranslations("professions"),
    getFormatter(),
  ]);
  const p = user.profile;
  const documents = await Promise.all(
    p.documents.map(async (d) => ({
      id: d.id,
      label: d.label,
      ready: d.media.status === "READY",
      url:
        d.media.status === "READY"
          ? await signedPrivateUrl(d.media.originalKey, { downloadName: d.media.originalName })
          : null,
    })),
  );
  const badge = {
    PENDING: "warning",
    APPROVED: "success",
    REJECTED: "danger",
    SUSPENDED: "danger",
  } as const;

  const rows: [string, React.ReactNode][] = [
    [t("colEmail"), user.email],
    [
      t("profession"),
      p.profession === "ANNET"
        ? `${tProf("ANNET")}: ${p.professionOther ?? ""}`
        : tProf(p.profession),
    ],
    [
      t("hpr"),
      p.hprNumber ? (
        <>
          {p.hprNumber}{" "}
          <a
            href="https://www.helsedirektoratet.no/tema/autorisasjon-og-spesialistutdanning/helsepersonellregisteret-hpr"
            rel="noopener noreferrer"
            className="ml-2 text-sm text-primary"
          >
            {t("hprCheck")}
          </a>
        </>
      ) : (
        "–"
      ),
    ],
    [t("authorization"), p.authorization ?? "–"],
    [t("workplace"), p.workplace ?? "–"],
    [t("city"), p.city ?? "–"],
    [
      t("colRegistered"),
      format.dateTime(user.createdAt, { dateStyle: "long", timeStyle: "short" }),
    ],
  ];

  return (
    <>
      <Link
        href="/admin/fagpersoner"
        className="mb-4 inline-block text-sm font-semibold text-primary"
      >
        ← {t("back")}
      </Link>
      <PageHeader
        title={user.name}
        actions={
          <div className="flex gap-2">
            <Badge variant={badge[user.status]}>{tStatus(user.status)}</Badge>
            {!user.emailVerified && <Badge>{t("emailUnverified")}</Badge>}
          </div>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Card>
            <h2 className="mb-4 text-lg">{t("details")}</h2>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[12rem_1fr]">
              {rows.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="font-semibold">{label}</dt>
                  <dd className="break-words">{value}</dd>
                </div>
              ))}
              {user.statusReason && (
                <div className="contents">
                  <dt className="font-semibold">{t("statusReason")}</dt>
                  <dd className="whitespace-pre-line">{user.statusReason}</dd>
                </div>
              )}
            </dl>
          </Card>
          <Card>
            <h2 className="mb-4 text-lg">{t("documents")}</h2>
            {documents.length === 0 ? (
              <p className="text-muted-foreground">{t("noDocuments")}</p>
            ) : (
              <ul className="space-y-2">
                {documents.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>{d.label}</span>
                    {d.url ? (
                      <a
                        href={d.url}
                        className="font-semibold text-primary"
                        rel="noopener noreferrer"
                      >
                        {t("download")}
                      </a>
                    ) : (
                      <Badge variant="info">{t("documentScanning")}</Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <Card>
          <ProfessionalActions
            userId={user.id}
            status={user.status}
            emailVerified={user.emailVerified}
          />
        </Card>
      </div>
    </>
  );
}
