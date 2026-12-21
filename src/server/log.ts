import pino from "pino";

/**
 * Structured logger. Never log personal data: no emails, names, IPs or message bodies.
 * Log ids (userId, articleId) instead. Known sensitive keys are redacted defensively.
 */
export const log = pino({
  level: process.env.LOG_LEVEL ?? "info",
  base: { service: process.env.SERVICE_NAME ?? "app" },
  redact: {
    paths: [
      "email",
      "*.email",
      "password",
      "*.password",
      "token",
      "*.token",
      "ip",
      "*.ip",
      "name",
      "*.name",
    ],
    censor: "[redacted]",
  },
});
