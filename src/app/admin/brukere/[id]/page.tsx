import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { DeleteAccountForm } from "@/components/account/delete-account-form";
import { ProfessionalActions } from "@/components/admin/professional-actions";
import { RoleForm } from "@/components/admin/role-form";
import { PageHeader } from "@/components/app/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { dynamicRoute } from "@/lib/route";
import { requireStaff } from "@/server/auth/session";
import { db } from "@/server/db";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.users");
  return { title: t("detailTitle") };
}

export default async function UserDetailPage({ params }: PageProps<"/admin/brukere/[id]">) {
  const actor = await requireStaff({ action: "user:manage" });
  const { id } = await params;
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      statusReason: true,
      emailVerified: true,
      twoFactorEnabled: true,
      createdAt: true,
      deletedAt: true,
      profile: { select: { userId: true } },
      _count: { select: { articles: true, media: true } },
    },
  });
  if (!user || user.deletedAt) notFound();
  const [t, format, log] = await Promise.all([
    getTranslations("admin.users"),
    getFormatter(),
    db.auditLog.findMany({
      where: { OR: [{ targetId: user.id }, { actorId: user.id }] },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);
  const self = actor.id === user.id;
  const dt = (d: Date) => format.dateTime(d, { dateStyle: "medium", timeStyle: "short" });

  return (
    <>
      <Link href="/admin/brukere" className="mb-4 inline-block text-sm">
        ← {t("back")}
      </Link>
      <PageHeader title={user.name} description={user.email} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-lg">{t("account")}</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="font-semibold">{t("role")}</dt>
            <dd>{t(`roles.${user.role}`)}</dd>
            <dt className="font-semibold">{t("colStatus")}</dt>
            <dd>
              <Badge
                variant={
                  user.status === "APPROVED"
                    ? "success"
                    : user.status === "SUSPENDED"
                      ? "danger"
                      : "neutral"
                }
              >
                {t(`status.${user.status}`)}
              </Badge>
              {user.statusReason && <span className="mt-1 block">{user.statusReason}</span>}
            </dd>
            <dt className="font-semibold">{t("emailVerified")}</dt>
            <dd>{user.emailVerified ? t("yes") : t("no")}</dd>
            <dt className="font-semibold">{t("col2fa")}</dt>
            <dd>{user.twoFactorEnabled ? t("yes") : t("no")}</dd>
            <dt className="font-semibold">{t("colArticles")}</dt>
            <dd>{user._count.articles}</dd>
            <dt className="font-semibold">{t("mediaCount")}</dt>
            <dd>{user._count.media}</dd>
            <dt className="font-semibold">{t("colCreated")}</dt>
            <dd>{dt(user.createdAt)}</dd>
          </dl>
          {user.profile && (
            <Link
              href={dynamicRoute(`/admin/fagpersoner/${user.id}`)}
              className="mt-4 inline-block font-semibold"
            >
              {t("openProfile")}
            </Link>
          )}
        </Card>
        <div className="space-y-6">
          {self ? (
            <Card>
              <p>{t("selfNote")}</p>
            </Card>
          ) : (
            <>
              <Card>
                <h2 className="mb-4 text-lg">{t("changeRole")}</h2>
                <RoleForm userId={user.id} role={user.role} />
              </Card>
              <Card>
                <h2 className="mb-4 text-lg">{t("accessHeading")}</h2>
                <ProfessionalActions
                  userId={user.id}
                  status={user.status}
                  emailVerified={user.emailVerified}
                />
              </Card>
              <Card>
                <h2 className="mb-2 text-lg">{t("deleteHeading")}</h2>
                <p className="mb-4 text-sm">{t("deleteIntro", { count: user._count.articles })}</p>
                <DeleteAccountForm userId={user.id} />
              </Card>
            </>
          )}
        </div>
      </div>
      <Card className="mt-6">
        <h2 className="mb-3 text-lg">{t("activity")}</h2>
        {log.length === 0 ? (
          <p className="text-muted-foreground">{t("noActivity")}</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {log.map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  <code className="font-mono">{a.action}</code> · {a.actorEmail ?? t("system")}
                </span>
                <time dateTime={a.createdAt.toISOString()} className="text-muted-foreground">
                  {dt(a.createdAt)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
