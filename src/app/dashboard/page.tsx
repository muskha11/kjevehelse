import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { requireUser, isStaff } from "@/server/auth/session";
import { db } from "@/server/db";

export default async function DashboardHome() {
  const user = await requireUser("/dashboard");
  const [t, format] = await Promise.all([getTranslations(), getFormatter()]);
  const notifications = await db.notification.findMany({
    where: { userId: user.id, readAt: null },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  const variant = {
    PENDING: "warning",
    APPROVED: "success",
    REJECTED: "danger",
    SUSPENDED: "danger",
  } as const;

  return (
    <>
      <PageHeader title={t("dashboard.welcome", { name: user.name })} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-lg">{t("dashboard.statusTitle")}</h2>
          <Badge variant={variant[user.status]}>{t(`admin.status.${user.status}`)}</Badge>
          <p className="mt-3">{t(`dashboard.status.${user.status}`)}</p>
          {isStaff(user) && (
            <p className="mt-4">
              {t("dashboard.staffHint")}{" "}
              <Link href="/admin" className="font-semibold text-primary">
                {t("dashboard.goToAdmin")}
              </Link>
            </p>
          )}
          {!user.twoFactorEnabled && (
            <p className="mt-4 rounded-lg bg-info p-3 text-sm text-info-foreground">
              {t("dashboard.twoFactorReminder")}{" "}
              <Link href="/dashboard/konto" className="font-semibold underline">
                {t("dashboard.twoFactorReminderLink")}
              </Link>
            </p>
          )}
        </Card>
        <Card>
          <h2 className="mb-3 text-lg">{t("dashboard.notificationsTitle")}</h2>
          {notifications.length === 0 ? (
            <p className="text-muted-foreground">{t("dashboard.noNotifications")}</p>
          ) : (
            <ul className="divide-y divide-border">
              {notifications.map((n) => (
                <li key={n.id} className="py-3">
                  <p>{t(`notifications.${n.type}` as never, (n.data ?? {}) as never)}</p>
                  <time
                    className="text-xs text-muted-foreground"
                    dateTime={n.createdAt.toISOString()}
                  >
                    {format.relativeTime(n.createdAt)}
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
