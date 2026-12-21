import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { ConfirmButton } from "@/components/admin/confirm-button";
import { PageHeader } from "@/components/app/app-shell";
import { SubmitButton } from "@/components/forms/submit-button";
import { Badge } from "@/components/ui/badge";
import { Callout } from "@/components/ui/callout";
import { Card } from "@/components/ui/card";
import { deleteMessageAction, setMessageStatusAction } from "@/server/actions/admin-site";
import { requireStaff } from "@/server/auth/session";
import { db } from "@/server/db";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.inbox");
  return { title: t("title") };
}

const STATUSES = ["NEW", "READ", "REPLIED", "ARCHIVED", "SPAM"] as const;

export default async function MessagePage({ params }: PageProps<"/admin/meldinger/[id]">) {
  await requireStaff({ action: "contact:read" });
  const { id } = await params;
  const message = await db.contactMessage.findUnique({ where: { id } });
  if (!message) notFound();
  const [t, tc, format] = await Promise.all([
    getTranslations("admin.inbox"),
    getTranslations(),
    getFormatter(),
  ]);
  const mailto = `mailto:${encodeURIComponent(message.email)}?subject=${encodeURIComponent(t("replySubject", { subject: message.subject }))}`;

  return (
    <>
      <Link href="/admin/meldinger" className="mb-4 inline-block text-sm">
        ← {t("back")}
      </Link>
      <PageHeader
        title={message.subject}
        actions={<Badge>{t(`status.${message.status}`)}</Badge>}
      />
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Card>
          <p className="mb-1 font-semibold">
            {message.name} &lt;{message.email}&gt;
          </p>
          <p className="mb-4 text-sm text-muted-foreground">
            {t("received", {
              date: format.dateTime(message.createdAt, { dateStyle: "long", timeStyle: "short" }),
            })}
          </p>
          <p className="break-words whitespace-pre-line">{message.message}</p>
        </Card>
        <div className="space-y-6">
          <Card className="space-y-4">
            <a
              href={mailto}
              className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground no-underline"
            >
              {t("reply")}
            </a>
            <Callout variant="info" label={tc("content.callout.info")}>
              {t("healthNote")}
            </Callout>
            <form action={setMessageStatusAction} className="space-y-2">
              <input type="hidden" name="messageId" value={message.id} />
              <label htmlFor="status" className="block text-sm font-semibold">
                {t("setStatus")}
              </label>
              <select
                id="status"
                name="status"
                defaultValue={message.status}
                className="min-h-11 w-full rounded-lg border border-input bg-surface px-3"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`status.${s}`)}
                  </option>
                ))}
              </select>
              <SubmitButton variant="outline" pendingLabel={tc("common.saving")}>
                {t("setStatus")}
              </SubmitButton>
            </form>
            <form action={deleteMessageAction}>
              <input type="hidden" name="messageId" value={message.id} />
              <ConfirmButton variant="danger" confirm={t("deleteConfirm")}>
                {t("delete")}
              </ConfirmButton>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
