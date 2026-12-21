"use server";

import { z } from "zod";

import { echoValues, fieldErrorsFrom, type FormState } from "@/lib/form-state";
import { contactSchema } from "@/lib/validation/contact";

import { db } from "../db";
import { log } from "../log";
import { notifyAdmins } from "../notifications";
import { looksLikeSpam } from "../spam";
import { verifyTurnstile } from "../turnstile";
import { consume, limitRequest } from "../rate-limit";
import { getClientIp, hashIdentifier } from "../request";

const feedbackSchema = z.object({
  kind: z.enum(["article", "page"]),
  id: z.string().min(1).max(40),
  helpful: z.boolean(),
});

export type FeedbackResult = "ok" | "duplicate" | "error";

/**
 * Anonymous "was this helpful?" vote. Only aggregate counters are stored. One vote per
 * visitor (hashed IP) and page per day, plus a general per-IP limit against abuse.
 */
export async function submitFeedbackAction(
  input: z.input<typeof feedbackSchema>,
): Promise<FeedbackResult> {
  const parsed = feedbackSchema.safeParse(input);
  if (!parsed.success) return "error";
  const { kind, id, helpful } = parsed.data;
  if (!(await limitRequest("feedback")).ok) return "error";
  const once = await consume(`feedback-once:${hashIdentifier(await getClientIp())}:${kind}:${id}`, {
    limit: 1,
    windowSec: 24 * 60 * 60,
  });
  if (!once.ok) return "duplicate";
  const data = helpful ? { helpfulYes: { increment: 1 } } : { helpfulNo: { increment: 1 } };
  const updated =
    kind === "article"
      ? await db.article.updateMany({ where: { id, status: "PUBLISHED" }, data })
      : await db.page.updateMany({ where: { id, status: "PUBLISHED" }, data });
  return updated.count === 1 ? "ok" : "error";
}

/**
 * Contact form. Messages are stored for the admin inbox; nothing is emailed back to the
 * sender, so the form cannot be abused to send mail to arbitrary addresses.
 */
export async function contactAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = echoValues(formData);
  // Honeypot: real visitors never see or fill this field. Pretend success.
  if (formData.get("website")) return { status: "success", message: "contact.success" };
  const parsed = contactSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values };
  if (!(await limitRequest("contact")).ok)
    return { status: "error", message: "errors.rateLimited", values };
  const token = formData.get("cf-turnstile-response");
  if (!(await verifyTurnstile(typeof token === "string" ? token : null, await getClientIp())))
    return { status: "error", message: "validation.captcha", values };

  const { name, email, subject, message } = parsed.data;
  const spam = await looksLikeSpam(`${name} ${subject} ${message}`);
  const saved = await db.contactMessage.create({
    data: { name, email, subject, message, status: spam ? "SPAM" : "NEW" },
    select: { id: true },
  });
  if (!spam) {
    await notifyAdmins("newContactMessage", { name, subject }, "/admin/meldinger").catch(
      (err: unknown) => log.error({ err, id: saved.id }, "contact notification failed"),
    );
  }
  return { status: "success", message: "contact.success" };
}
