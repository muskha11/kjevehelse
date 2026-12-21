/** Cache tags for unstable_cache + revalidateTag. Keep all tag names here. */
export const TAGS = {
  settings: "settings",
  articles: "articles",
  article: (id: string) => `article:${id}`,
  pages: "pages",
  page: (slug: string) => `page:${slug}`,
  faq: "faq",
  professionals: "professionals",
  professional: (slug: string) => `professional:${slug}`,
  taxonomy: "taxonomy",
  redirects: "redirects",
} as const;
