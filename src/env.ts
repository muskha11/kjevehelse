import { z } from "zod";

/**
 * Server environment, validated once at import time. Importing this module from
 * client code is a build error (secrets must never reach the browser); public
 * values are exposed through `publicEnv` below.
 */

const bool = z
  .enum(["true", "false", "1", "0", ""])
  .default("false")
  .transform((v) => v === "true" || v === "1");

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v === "" ? undefined : v));

const serverSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    APP_URL: z.url().transform((v) => v.replace(/\/$/, "")),
    /** URL the worker uses to reach the app (defaults to APP_URL). */
    INTERNAL_APP_URL: optionalString.pipe(z.url().optional()),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),

    DATABASE_URL: z.string().startsWith("postgres"),

    BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
    INTERNAL_API_SECRET: z.string().min(32, "INTERNAL_API_SECRET must be at least 32 characters"),

    S3_ENDPOINT: optionalString.pipe(z.url().optional()),
    S3_REGION: z.string().min(1),
    S3_ACCESS_KEY_ID: z.string().min(1),
    S3_SECRET_ACCESS_KEY: z.string().min(1),
    S3_FORCE_PATH_STYLE: bool,
    S3_BUCKET_PRIVATE: z.string().min(3),
    S3_BUCKET_PUBLIC: z.string().min(3),
    S3_PUBLIC_URL: z.url().transform((v) => v.replace(/\/$/, "")),

    SMTP_HOST: z.string().min(1),
    SMTP_PORT: z.coerce.number().int().positive(),
    SMTP_SECURE: bool,
    SMTP_USER: optionalString,
    SMTP_PASSWORD: optionalString,
    MAIL_FROM: z.string().min(3),
    ADMIN_NOTIFY_EMAIL: z.email(),

    NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(1),
    TURNSTILE_SECRET_KEY: z.string().min(1),

    CLAMAV_ENABLED: bool,
    CLAMAV_HOST: z.string().default("localhost"),
    CLAMAV_PORT: z.coerce.number().int().positive().default(3310),
    FFMPEG_PATH: z.string().default("ffmpeg"),
    FFPROBE_PATH: z.string().default("ffprobe"),
    VIDEO_HLS: bool,

    SENTRY_DSN: optionalString.pipe(z.url().optional()),
    SENTRY_ENVIRONMENT: optionalString,
    NEXT_PUBLIC_PLAUSIBLE_DOMAIN: optionalString,

    SEED_ADMIN_EMAIL: optionalString.pipe(z.email().optional()),
    SEED_ADMIN_PASSWORD: optionalString,
  })
  .superRefine((env, ctx) => {
    // Guards for real deployments. Production builds served on localhost (CI, E2E) are exempt.
    const deployed =
      env.NODE_ENV === "production" &&
      !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(env.APP_URL);
    if (deployed && !env.CLAMAV_ENABLED) {
      ctx.addIssue({
        code: "custom",
        path: ["CLAMAV_ENABLED"],
        message: "Virus scanning cannot be disabled in production",
      });
    }
    if (deployed && env.TURNSTILE_SECRET_KEY.startsWith("1x0000")) {
      ctx.addIssue({
        code: "custom",
        path: ["TURNSTILE_SECRET_KEY"],
        message: "Turnstile test keys cannot be used in production",
      });
    }
  });

export type Env = z.infer<typeof serverSchema>;

function parseEnv(): Env {
  // `next build` inside Docker compiles without runtime secrets. Nothing is rendered at build
  // time (all pages are dynamic, see DECISIONS D12), so values are only read at runtime, where
  // validation always runs.
  if (process.env.SKIP_ENV_VALIDATION === "1") return process.env as unknown as Env;
  const parsed = serverSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return parsed.data;
}

export const env: Env = parseEnv();
