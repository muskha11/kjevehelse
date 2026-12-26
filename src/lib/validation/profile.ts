import { z } from "zod";

import { PROFESSIONS } from "../professions";
import { hprSchema } from "./auth";

const text = (max: number) => z.string().trim().max(max, "validation.tooLong");
const isHttpUrl = (v: string) => {
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
};
const optionalUrl = z.union([
  z.literal(""),
  z.string().trim().max(500, "validation.tooLong").refine(isHttpUrl, "validation.url"),
]);

/** The professional's own profile form. Credential fields are listed in CREDENTIAL_FIELDS. */
export const profileSchema = z
  .object({
    name: z.string().trim().min(2, "validation.required").max(120, "validation.tooLong"),
    profession: z.enum(PROFESSIONS, { error: "validation.required" }),
    professionOther: text(120),
    hprNumber: z.union([z.literal(""), hprSchema]),
    authorization: text(500),
    title: text(120),
    workplace: z.string().trim().min(2, "validation.required").max(160, "validation.tooLong"),
    city: z.string().trim().min(2, "validation.required").max(80, "validation.tooLong"),
    county: text(80),
    bio: text(3000),
    education: text(1000),
    specialties: text(500),
    yearsExperience: z.union([
      z.literal(""),
      z.coerce
        .number()
        .int("validation.number")
        .min(0, "validation.number")
        .max(70, "validation.number"),
    ]),
    clinicName: text(160),
    clinicAddress: text(300),
    website: optionalUrl,
    bookingUrl: optionalUrl,
    languages: text(300),
    visible: z.boolean(),
    photoId: z.string().max(40),
  })
  .superRefine((v, ctx) => {
    if (v.profession === "ANNET" && !v.professionOther)
      ctx.addIssue({ code: "custom", path: ["professionOther"], message: "validation.required" });
    if (!v.hprNumber && !v.authorization)
      ctx.addIssue({
        code: "custom",
        path: ["hprNumber"],
        message: "validation.hprOrAuthorization",
      });
  });
export type ProfileInput = z.infer<typeof profileSchema>;

/** Form values as text, the way the form shows them. */
export type ProfileFormValues = Record<
  | "name"
  | "profession"
  | "professionOther"
  | "hprNumber"
  | "authorization"
  | "title"
  | "workplace"
  | "city"
  | "county"
  | "bio"
  | "education"
  | "specialties"
  | "yearsExperience"
  | "clinicName"
  | "clinicAddress"
  | "website"
  | "bookingUrl"
  | "languages"
  | "photoId",
  string
> & { visible: boolean };

/** Changing these after approval needs an admin's approval (docs/DECISIONS.md D6). */
export const CREDENTIAL_FIELDS = [
  "name",
  "profession",
  "professionOther",
  "hprNumber",
  "authorization",
  "title",
] as const;
export type CredentialField = (typeof CREDENTIAL_FIELDS)[number];

/** "a, b ,c" → ["a","b","c"] (deduplicated, max 20). */
export function splitList(value: string): string[] {
  return [
    ...new Set(
      value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ].slice(0, 20);
}
