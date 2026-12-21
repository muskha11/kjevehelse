import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/app-shell";
import { Card } from "@/components/ui/card";
import { requireStaff } from "@/server/auth/session";
import { db } from "@/server/db";
import { can } from "@/server/policy";

export default async function AdminHome() {
  const user = await requireStaff();
  const [t, format] = await Promise.all([getTranslations("admin"), getFormatter()]);
  const showProfessionals = can(user, { action: "profile:approve" });
  const showArticles = can(user, { action: "article:review" });
  const showInbox = can(user, { action: "contact:read" });
  const [pending, toReview, newMessages, activity] = await Promise.all([
    showProfessionals
      ? db.user.count({
          where: {
            status: "PENDING",
            emailVerified: true,
            deletedAt: null,
            role: "PENDING_PROFESSIONAL",
          },
        })
      : Promise.resolve(0),
    showArticles
      ? db.article.count({ where: { status: { in: ["SUBMITTED", "IN_REVIEW"] } } })
      : Promise.resolve(0),
    showInbox ? db.contactMessage.count({ where: { status: "NEW" } }) : Promise.resolve(0),
    can(user, { action: "audit:read" })
      ? db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 10 })
      : Promise.resolve([]),
  ]);

  return (
    <>
      <PageHeader title={t("title")} />
      <div className="grid gap-6 lg:grid-cols-3">
        {showProfessionals && (
          <Card>
            <p className="text-sm text-muted-foreground">{t("overview.pendingProfessionals")}</p>
            <p className="mt-2 text-4xl font-bold">{pending}</p>
            <Link
              href="/admin/fagpersoner?status=PENDING"
              className="mt-3 inline-block font-semibold text-primary"
            >
              {t("nav.professionals")} →
            </Link>
          </Card>
        )}
        {showArticles && (
          <Card>
            <p className="text-sm text-muted-foreground">{t("overview.articlesToReview")}</p>
            <p className="mt-2 text-4xl font-bold">{toReview}</p>
            <Link
              href="/admin/artikler?status=review"
              className="mt-3 inline-block font-semibold text-primary"
            >
              {t("nav.articles")} →
            </Link>
          </Card>
        )}
        {showInbox && (
          <Card>
            <p className="text-sm text-muted-foreground">{t("overview.newMessages")}</p>
            <p className="mt-2 text-4xl font-bold">{newMessages}</p>
            <Link
              href="/admin/meldinger?status=NEW"
              className="mt-3 inline-block font-semibold text-primary"
            >
              {t("nav.messages")} →
            </Link>
          </Card>
        )}
        <Card className="lg:col-span-3">
          <h2 className="mb-3 text-lg">{t("overview.recentActivity")}</h2>
          {activity.length === 0 ? (
            <p className="text-muted-foreground">{t("overview.noActivity")}</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {activity.map((a) => (
                <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>
                    <code className="font-mono">{a.action}</code> · {a.actorEmail ?? "system"}
                  </span>
                  <time dateTime={a.createdAt.toISOString()} className="text-muted-foreground">
                    {format.dateTime(a.createdAt, { dateStyle: "short", timeStyle: "short" })}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
