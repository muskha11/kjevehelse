import { render, toPlainText } from "@react-email/render";
import { createTransport, type Transporter } from "nodemailer";

import { log } from "../log";
import { type EmailContent, EmailLayout } from "./layout";

/**
 * Email transport. Reads configuration from process.env directly so the worker can use it too.
 * Callers pass already-translated content built by ./messages.ts.
 */
let transporter: Transporter | null = null;

function transport(): Transporter {
  transporter ??= createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
      : undefined,
  });
  return transporter;
}

export async function sendEmail(to: string, content: EmailContent): Promise<void> {
  const html = await render(<EmailLayout {...content} />);
  await transport().sendMail({
    from: process.env.MAIL_FROM,
    to,
    subject: content.subject,
    html,
    text: toPlainText(html),
  });
}

/** Fire-and-forget variant for request paths where timing must not reveal anything. */
export function sendEmailInBackground(to: string, content: EmailContent, context: string): void {
  sendEmail(to, content).catch((err: unknown) =>
    log.error({ err, context }, "email delivery failed"),
  );
}
