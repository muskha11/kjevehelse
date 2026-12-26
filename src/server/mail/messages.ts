import type { EmailContent } from "./layout";
import { tAll, tEmail } from "./translator";

/** Builders for every transactional email. Text comes from messages/nb.json → email.*. */

export const emails = {
  verify: (name: string, url: string): EmailContent => ({
    subject: tEmail("verify.subject"),
    name,
    paragraphs: [tEmail("verify.body")],
    action: { label: tEmail("verify.button"), url },
    footnote: tEmail("ignore"),
  }),
  reset: (name: string, url: string): EmailContent => ({
    subject: tEmail("reset.subject"),
    name,
    paragraphs: [tEmail("reset.body")],
    action: { label: tEmail("reset.button"), url },
    footnote: tEmail("ignore"),
  }),
  alreadyRegistered: (name: string, resetUrl: string): EmailContent => ({
    subject: tEmail("alreadyRegistered.subject"),
    name,
    paragraphs: [tEmail("alreadyRegistered.body")],
    action: { label: tEmail("alreadyRegistered.button"), url: resetUrl },
    footnote: tEmail("ignore"),
  }),
  registrationReceived: (name: string): EmailContent => ({
    subject: tEmail("registrationReceived.subject"),
    name,
    paragraphs: [tEmail("registrationReceived.body")],
  }),
  adminNewRegistration: (name: string, profession: string, url: string): EmailContent => ({
    subject: tEmail("adminNewRegistration.subject"),
    paragraphs: [tEmail("adminNewRegistration.body", { name, profession })],
    action: { label: tEmail("adminNewRegistration.button"), url },
  }),
  approved: (name: string, url: string): EmailContent => ({
    subject: tEmail("approved.subject"),
    name,
    paragraphs: [tEmail("approved.body")],
    action: { label: tEmail("approved.button"), url },
  }),
  rejected: (name: string, reason: string): EmailContent => ({
    subject: tEmail("rejected.subject"),
    name,
    paragraphs: [
      tEmail("rejected.body"),
      `${tEmail("rejected.reasonLabel")}\n${reason}`,
      tEmail("rejected.contact"),
    ],
  }),
  suspended: (name: string, reason: string): EmailContent => ({
    subject: tEmail("suspended.subject"),
    name,
    paragraphs: [
      tEmail("suspended.body"),
      `${tEmail("suspended.reasonLabel")}\n${reason}`,
      tEmail("rejected.contact"),
    ],
  }),
  reactivated: (name: string, url: string): EmailContent => ({
    subject: tEmail("reactivated.subject"),
    name,
    paragraphs: [tEmail("reactivated.body")],
    action: { label: tEmail("reactivated.button"), url },
  }),
  passwordChanged: (name: string): EmailContent => ({
    subject: tEmail("passwordChanged.subject"),
    name,
    paragraphs: [tEmail("passwordChanged.body")],
  }),
  accountDeleted: (name: string): EmailContent => ({
    subject: tEmail("accountDeleted.subject"),
    name,
    paragraphs: [tEmail("accountDeleted.body")],
  }),
  accountDeletedByAdmin: (name: string): EmailContent => ({
    subject: tEmail("accountDeleted.subject"),
    name,
    paragraphs: [tEmail("accountDeleted.bodyByAdmin")],
  }),
  twoFactorChanged: (name: string, enabled: boolean): EmailContent => ({
    subject: tEmail("twoFactorChanged.subject"),
    name,
    paragraphs: [
      tEmail("twoFactorChanged.body", {
        change: enabled
          ? tAll("account.twoFactorEnabledShort")
          : tAll("account.twoFactorDisabledShort"),
      }),
    ],
  }),
  articleChangesRequested: (
    name: string,
    title: string,
    message: string,
    url: string,
  ): EmailContent => ({
    subject: tEmail("articleChangesRequested.subject"),
    name,
    paragraphs: [
      tEmail("articleChangesRequested.body", { title }),
      `${tEmail("articleChangesRequested.messageLabel")}\n${message}`,
    ],
    action: { label: tEmail("articleChangesRequested.button"), url },
  }),
  articlePublished: (name: string, title: string, url: string): EmailContent => ({
    subject: tEmail("articlePublished.subject"),
    name,
    paragraphs: [tEmail("articlePublished.body", { title })],
    action: { label: tEmail("articlePublished.button"), url },
  }),
  articleRejected: (name: string, title: string, reason: string): EmailContent => ({
    subject: tEmail("articleRejected.subject"),
    name,
    paragraphs: [
      tEmail("articleRejected.body", { title }),
      `${tEmail("articleRejected.reasonLabel")}\n${reason}`,
      tEmail("rejected.contact"),
    ],
  }),
};
