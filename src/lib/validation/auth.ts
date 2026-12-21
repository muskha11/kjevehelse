import { z } from "zod";

import { PROFESSIONS } from "@/lib/professions";

/**
 * Auth form schemas shared by client and server. Error messages are message keys under
 * `validation.*` in messages/nb.json, translated where they are displayed.
 */

export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

export const emailSchema = z
  .string({ error: "validation.required" })
  .trim()
  .toLowerCase()
  .min(1, "validation.required")
  .max(254, "validation.tooLong")
  .pipe(z.email({ error: "validation.email" }));

export const passwordSchema = z
  .string({ error: "validation.required" })
  .min(PASSWORD_MIN, "validation.passwordTooShort")
  .max(PASSWORD_MAX, "validation.tooLong");

/** Same-origin relative path only; anything else falls back to undefined. */
export const nextPathSchema = z
  .string()
  .optional()
  .transform((v) => (v && /^\/(?!\/)[\w\-/?=&.%]*$/.test(v) ? v : undefined));

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "validation.required").max(PASSWORD_MAX, "validation.tooLong"),
  next: nextPathSchema,
});

export const twoFactorSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((v) => v.replace(/\s+/g, ""))
    .pipe(z.string().regex(/^(\d{6}|[A-Za-z0-9-]{10,11})$/, "validation.twoFactorCode")),
  method: z.enum(["totp", "backup"]).default("totp"),
  next: nextPathSchema,
});

/** HPR numbers are up to 9 digits (Helsepersonellregisteret). */
export const hprSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/\s+/g, ""))
  .pipe(z.string().regex(/^\d{4,9}$/, "validation.hpr"));

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, "validation.required").max(120, "validation.tooLong"),
    email: emailSchema,
    password: passwordSchema,
    passwordConfirm: z.string(),
    profession: z.enum(PROFESSIONS, { error: "validation.required" }),
    professionOther: z.string().trim().max(120, "validation.tooLong").optional(),
    hprNumber: z.union([z.literal(""), hprSchema]).optional(),
    authorization: z.string().trim().max(500, "validation.tooLong").optional(),
    workplace: z.string().trim().min(2, "validation.required").max(160, "validation.tooLong"),
    city: z.string().trim().min(2, "validation.required").max(80, "validation.tooLong"),
    terms: z.literal("on", { error: "validation.termsRequired" }),
  })
  .superRefine((v, ctx) => {
    if (v.password !== v.passwordConfirm)
      ctx.addIssue({
        code: "custom",
        path: ["passwordConfirm"],
        message: "validation.passwordMismatch",
      });
    if (v.profession === "ANNET" && !v.professionOther)
      ctx.addIssue({ code: "custom", path: ["professionOther"], message: "validation.required" });
    if (!v.hprNumber && !v.authorization)
      ctx.addIssue({
        code: "custom",
        path: ["hprNumber"],
        message: "validation.hprOrAuthorization",
      });
  });

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({
    token: z.string().min(10).max(200),
    password: passwordSchema,
    passwordConfirm: z.string(),
  })
  .refine((v) => v.password === v.passwordConfirm, {
    path: ["passwordConfirm"],
    message: "validation.passwordMismatch",
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "validation.required"),
    password: passwordSchema,
    passwordConfirm: z.string(),
  })
  .refine((v) => v.password === v.passwordConfirm, {
    path: ["passwordConfirm"],
    message: "validation.passwordMismatch",
  });

export const reasonSchema = z
  .string()
  .trim()
  .min(10, "validation.reasonTooShort")
  .max(2000, "validation.tooLong");
