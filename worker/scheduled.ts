import type { PrismaClient } from "@/generated/prisma/client";
import { dueScheduledArticles, publishApproved } from "@/server/articles/publish";
import { emails } from "@/server/mail/messages";
import { sendEmail } from "@/server/mail/send";

type Deps = {
  db: PrismaClient;
  appUrl: string;
  /** Asks the app to drop cached pages for these tags. */
  revalidate: (tags: string[]) => Promise<void>;
  log: { info: (o: object, m: string) => void; error: (o: object, m: string) => void };
};

/** Publishes due scheduled articles; one failing article does not block the rest. */
export async function publishDueArticles({ db, appUrl, revalidate, log }: Deps, now = new Date()) {
  const ids = await dueScheduledArticles(db, now);
  let published = 0;
  for (const id of ids) {
    try {
      const done = await publishApproved(db, id, null, now);
      if (!done) continue;
      published++;
      const author = await db.user.findUnique({
        where: { id: done.authorId },
        select: { email: true, name: true, deletedAt: true },
      });
      if (author && !author.deletedAt) {
        await db.notification.create({
          data: {
            userId: done.authorId,
            type: "articlePublished",
            data: { title: done.title },
            href: `/dashboard/artikler/${id}`,
          },
        });
        await sendEmail(
          author.email,
          emails.articlePublished(author.name, done.title, `${appUrl}/artikler/${done.slug}`),
        ).catch((err: unknown) => log.error({ err, articleId: id }, "publish email failed"));
      }
    } catch (err) {
      log.error({ err, articleId: id }, "scheduled publish failed");
    }
  }
  if (published > 0) {
    await revalidate(["articles", "taxonomy"]);
    log.info({ published }, "scheduled articles published");
  }
  return published;
}
