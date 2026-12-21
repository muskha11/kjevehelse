import "server-only";

import { env } from "@/env";

import { db } from "../db";
import { emails } from "../mail/messages";
import { sendEmailInBackground } from "../mail/send";
import { tAll } from "../mail/translator";
import { notifyAdmins } from "../notifications";

/**
 * Runs once a professional has verified their email address: confirms receipt to the user and
 * puts the registration in the admin queue (email + in-app notification).
 */
export async function onEmailVerified(userId: string): Promise<void> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      name: true,
      email: true,
      role: true,
      status: true,
      profile: { select: { profession: true } },
    },
  });
  if (!user || user.role !== "PENDING_PROFESSIONAL" || user.status !== "PENDING" || !user.profile)
    return;

  const profession = tAll(`professions.${user.profile.profession}`);
  sendEmailInBackground(
    user.email,
    emails.registrationReceived(user.name),
    "registration-received",
  );
  sendEmailInBackground(
    env.ADMIN_NOTIFY_EMAIL,
    emails.adminNewRegistration(
      user.name,
      profession,
      `${env.APP_URL}/admin/fagpersoner/${userId}`,
    ),
    "admin-new-registration",
  );
  await notifyAdmins("newRegistration", { name: user.name }, `/admin/fagpersoner/${userId}`);
}
