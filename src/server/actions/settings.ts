"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import type { Prisma } from "@/generated/prisma/client";
import { echoValues, fieldErrorsFrom, type FormState } from "@/lib/form-state";
import { HOME_SECTIONS, SETTINGS_SCHEMAS, type SettingsKey } from "@/lib/settings";

import { audit } from "../audit";
import { actionUser } from "../auth/session";
import { TAGS } from "../cache-tags";
import { db } from "../db";
import { authorize } from "../policy";
import { SETTINGS_TAG } from "../settings";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const optional = (v: string) => v || undefined;
const num = (fd: FormData, k: string) => (str(fd, k) === "" ? Number.NaN : Number(str(fd, k)));

/** "Label | https://…" per line → [{ label, url }] (blank lines ignored). */
function parseLinkLines(text: string, urlKey: "url" | "href") {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [label = "", target = ""] = line.split("|").map((p) => p.trim());
      return { label, [urlKey]: target } as { label: string } & Record<typeof urlKey, string>;
    });
}

async function fromForm(key: SettingsKey, fd: FormData): Promise<unknown> {
  switch (key) {
    case "site":
      return {
        name: str(fd, "name"),
        tagline: str(fd, "tagline"),
        contactEmail: str(fd, "contactEmail"),
        contactPhone: optional(str(fd, "contactPhone")),
        organisation: optional(str(fd, "organisation")),
        address: optional(str(fd, "address")),
        seoDefaultDescription: str(fd, "seoDefaultDescription"),
        socialLinks: parseLinkLines(str(fd, "socialLinks"), "url"),
        footerLinks: parseLinkLines(str(fd, "footerLinks"), "href"),
        registrationOpen: fd.get("registrationOpen") === "on",
        maintenanceMode: fd.get("maintenanceMode") === "on",
        maintenanceMessage: str(fd, "maintenanceMessage"),
        announcement: {
          enabled: fd.get("announcement.enabled") === "on",
          text: str(fd, "announcement.text"),
          href: optional(str(fd, "announcement.href")),
          variant: str(fd, "announcement.variant") || "info",
        },
      };
    case "uploads":
      return {
        imageMaxMb: num(fd, "imageMaxMb"),
        videoMaxMb: num(fd, "videoMaxMb"),
        captionMaxKb: num(fd, "captionMaxKb"),
        documentMaxMb: num(fd, "documentMaxMb"),
        userQuotaMb: num(fd, "userQuotaMb"),
      };
    case "homepage":
      return {
        hero: {
          title: str(fd, "hero.title"),
          lead: str(fd, "hero.lead"),
          ctaLabel: str(fd, "hero.ctaLabel"),
          ctaHref: str(fd, "hero.ctaHref"),
        },
        sections: HOME_SECTIONS.map((id) => ({
          id,
          visible: fd.get(`section.${id}.visible`) === "on",
          order: num(fd, `section.${id}.order`) || 0,
        }))
          .sort((a, b) => a.order - b.order)
          .map(({ id, visible }) => ({ id, visible })),
        whatIs: { title: str(fd, "whatIs.title"), body: str(fd, "whatIs.body") },
        trust: {
          title: str(fd, "trust.title"),
          body: str(fd, "trust.body"),
          ctaLabel: str(fd, "trust.ctaLabel"),
          ctaHref: str(fd, "trust.ctaHref"),
        },
        cta: {
          title: str(fd, "cta.title"),
          body: str(fd, "cta.body"),
          buttonLabel: str(fd, "cta.buttonLabel"),
          buttonHref: str(fd, "cta.buttonHref"),
        },
        featuredArticleIds: fd.getAll("featuredArticleIds").map(String),
        featuredProfessionalIds: fd.getAll("featuredProfessionalIds").map(String),
      };
  }
}

/** Zod paths ("announcement.text", "socialLinks.1.url") → the form field that holds them. */
function fieldFor(path: string): string {
  // Array paths collapse to their field ("featuredArticleIds.6" → "featuredArticleIds").
  if (path.startsWith("socialLinks")) return "socialLinks";
  if (path.startsWith("footerLinks")) return "footerLinks";
  if (path.startsWith("featuredArticleIds")) return "featuredArticleIds";
  if (path.startsWith("featuredProfessionalIds")) return "featuredProfessionalIds";
  return path;
}

async function save(key: SettingsKey, formData: FormData): Promise<FormState> {
  const user = await actionUser();
  authorize(user, { action: key === "homepage" ? "content:manage" : "settings:manage" });
  const parsed = SETTINGS_SCHEMAS[key].safeParse(await fromForm(key, formData));
  if (!parsed.success) {
    const fieldErrors = Object.fromEntries(
      Object.entries(fieldErrorsFrom(parsed.error)).map(([k, v]) => {
        const field = fieldFor(k);
        if (field.startsWith("featured")) return [field, "admin.homepage.tooMany"];
        return [
          field,
          v.startsWith("validation.") || v.startsWith("admin.") ? v : "admin.settings.invalid",
        ];
      }),
    );
    return {
      status: "error",
      message: "errors.validation",
      fieldErrors,
      values: echoValues(formData),
    };
  }
  const before = await db.siteSetting.findUnique({ where: { key } });
  const value = parsed.data as Prisma.InputJsonValue;
  await db.siteSetting.upsert({
    where: { key },
    create: { key, value, updatedBy: user.id },
    update: { value, updatedBy: user.id },
  });
  await audit({
    actor: user,
    action: `settings.${key}`,
    targetType: "SiteSetting",
    targetId: key,
    before: before?.value,
    after: value,
  });
  revalidateTag(SETTINGS_TAG, { expire: 0 });
  if (key === "homepage") revalidateTag(TAGS.professionals, { expire: 0 });
  revalidatePath("/", "layout");
  return { status: "success", message: "admin.settings.saved" };
}

export async function saveSiteSettingsAction(_prev: FormState, formData: FormData) {
  return save("site", formData);
}
export async function saveUploadSettingsAction(_prev: FormState, formData: FormData) {
  return save("uploads", formData);
}
export async function saveHomepageAction(_prev: FormState, formData: FormData) {
  return save("homepage", formData);
}
