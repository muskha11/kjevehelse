import { z } from "zod";

import messages from "../../messages/nb.json";

/**
 * Typed site settings stored as JSON rows in `site_setting`. Each key has a schema and
 * defaults; stored values are merged over defaults so new fields never break old rows.
 */

const httpUrl = z.url({ protocol: /^https?$/ });
const internalOrHttpUrl = z.union([z.string().regex(/^\/[^/]/), z.literal("/"), httpUrl]);

export const siteSettingsSchema = z.object({
  name: z.string().min(2).max(60),
  tagline: z.string().max(160),
  contactEmail: z.email(),
  contactPhone: z.string().max(40).optional(),
  organisation: z.string().max(120).optional(),
  address: z.string().max(200).optional(),
  socialLinks: z.array(z.object({ label: z.string().min(1).max(40), url: httpUrl })).max(10),
  footerLinks: z
    .array(z.object({ label: z.string().min(1).max(60), href: internalOrHttpUrl }))
    .max(20),
  seoDefaultDescription: z.string().max(300),
  registrationOpen: z.boolean(),
  maintenanceMode: z.boolean(),
  maintenanceMessage: z.string().max(500),
  announcement: z.object({
    enabled: z.boolean(),
    text: z.string().max(240),
    href: internalOrHttpUrl.optional(),
    variant: z.enum(["info", "warning"]),
  }),
});
export type SiteSettings = z.infer<typeof siteSettingsSchema>;

export const HOME_SECTIONS = [
  "quickLinks",
  "whatIs",
  "featured",
  "latest",
  "professionals",
  "faq",
  "trust",
  "cta",
] as const;
export type HomeSectionId = (typeof HOME_SECTIONS)[number];

export const homepageSettingsSchema = z.object({
  hero: z.object({
    title: z.string().min(3).max(120),
    lead: z.string().max(400),
    ctaLabel: z.string().max(60),
    ctaHref: internalOrHttpUrl,
    imageMediaId: z.string().optional(),
  }),
  sections: z
    .array(z.object({ id: z.enum(HOME_SECTIONS), visible: z.boolean() }))
    .refine((s) => new Set(s.map((x) => x.id)).size === s.length, "Duplikate seksjoner"),
  whatIs: z.object({ title: z.string().max(120), body: z.string().max(1200) }),
  trust: z.object({
    title: z.string().max(120),
    body: z.string().max(800),
    ctaLabel: z.string().max(60),
    ctaHref: internalOrHttpUrl,
  }),
  cta: z.object({
    title: z.string().max(120),
    body: z.string().max(500),
    buttonLabel: z.string().max(60),
    buttonHref: internalOrHttpUrl,
  }),
  featuredArticleIds: z.array(z.string()).max(6),
  featuredProfessionalIds: z.array(z.string()).max(6),
});
export type HomepageSettings = z.infer<typeof homepageSettingsSchema>;

export const uploadSettingsSchema = z.object({
  imageMaxMb: z.number().int().min(1).max(50),
  videoMaxMb: z.number().int().min(10).max(5000),
  captionMaxKb: z.number().int().min(16).max(2048),
  documentMaxMb: z.number().int().min(1).max(50),
  userQuotaMb: z.number().int().min(50).max(100_000),
});
export type UploadSettings = z.infer<typeof uploadSettingsSchema>;

export const cookieSettingsSchema = z.object({
  bannerTitle: z.string().max(120),
  bannerBody: z.string().max(800),
  embedNotice: z.string().max(400),
});
export type CookieSettings = z.infer<typeof cookieSettingsSchema>;

const h = messages.home;

export const SETTINGS_DEFAULTS = {
  site: {
    name: messages.site.name,
    tagline: messages.site.tagline,
    contactEmail: "post@kjevehelse.no",
    socialLinks: [],
    footerLinks: [],
    seoDefaultDescription: messages.site.description,
    registrationOpen: true,
    maintenanceMode: false,
    maintenanceMessage: "Nettstedet er midlertidig utilgjengelig på grunn av vedlikehold.",
    announcement: { enabled: false, text: "", variant: "info" },
  } satisfies SiteSettings,
  homepage: {
    hero: { title: h.heroTitle, lead: h.heroLead, ctaLabel: h.ctaButton, ctaHref: "/kunnskap" },
    sections: HOME_SECTIONS.map((id) => ({ id, visible: true })),
    whatIs: { title: h.whatIsTitle, body: h.whatIsBody },
    trust: {
      title: h.trustTitle,
      body: h.trustBody,
      ctaLabel: h.trustCta,
      ctaHref: "/redaksjonell-praksis",
    },
    cta: { title: h.ctaTitle, body: h.ctaBody, buttonLabel: h.ctaButton, buttonHref: "/kunnskap" },
    featuredArticleIds: [],
    featuredProfessionalIds: [],
  } satisfies HomepageSettings,
  uploads: {
    imageMaxMb: 15,
    videoMaxMb: 500,
    captionMaxKb: 512,
    documentMaxMb: 10,
    userQuotaMb: 2048,
  } satisfies UploadSettings,
  cookies: {
    bannerTitle: "Informasjonskapsler",
    bannerBody:
      "Vi bruker bare nødvendige informasjonskapsler for innlogging og for å huske valgene dine. Vi bruker ikke sporing eller annonsering.",
    embedNotice:
      "Videoen lastes fra en ekstern tjeneste som kan sette informasjonskapsler og registrere IP-adressen din. Klikk for å laste den.",
  } satisfies CookieSettings,
};

export const SETTINGS_SCHEMAS = {
  site: siteSettingsSchema,
  homepage: homepageSettingsSchema,
  uploads: uploadSettingsSchema,
  cookies: cookieSettingsSchema,
} as const;

export type SettingsKey = keyof typeof SETTINGS_SCHEMAS;
export type SettingsValue<K extends SettingsKey> = z.infer<(typeof SETTINGS_SCHEMAS)[K]>;

/** Merge a stored value over defaults and validate; invalid stored data falls back to defaults. */
export function resolveSettings<K extends SettingsKey>(key: K, stored: unknown): SettingsValue<K> {
  const defaults = SETTINGS_DEFAULTS[key];
  const merged =
    stored && typeof stored === "object" ? { ...defaults, ...(stored as object) } : defaults;
  const parsed = SETTINGS_SCHEMAS[key].safeParse(merged);
  return (parsed.success ? parsed.data : defaults) as SettingsValue<K>;
}
