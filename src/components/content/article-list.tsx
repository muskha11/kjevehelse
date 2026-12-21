import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { ARTICLE_SORTS, type ArticleSort, type ArticleCardData } from "@/server/queries/articles";

import { ArticleCard } from "./article-card";

/**
 * Filterable list used by /artikler, /kategori/[slug] and /emne/[slug]. Filters are a plain
 * GET form, so they work without JavaScript and every state has a shareable URL.
 */
export async function ArticleList({
  basePath,
  q,
  sort,
  page,
  total,
  totalPages,
  items,
  categories,
  category,
}: {
  basePath: string;
  q: string;
  sort: ArticleSort;
  page: number;
  total: number;
  totalPages: number;
  items: ArticleCardData[];
  /** Omit to hide the category filter (category pages). */
  categories?: { slug: string; name: string; count: number }[];
  category?: string;
}) {
  const t = await getTranslations("articles");
  const sortLabel: Record<ArticleSort, string> = {
    newest: t("sortNewest"),
    popular: t("sortPopular"),
    updated: t("sortUpdated"),
  };
  return (
    <>
      <form
        method="get"
        action={basePath}
        role="search"
        className="mb-8 grid gap-4 rounded-xl border border-border bg-surface p-4 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end"
      >
        <div>
          <label htmlFor="artikler-q" className="mb-1 block text-sm font-semibold">
            {t("searchLabel")}
          </label>
          <Input id="artikler-q" name="q" type="search" defaultValue={q} />
        </div>
        {categories && (
          <div>
            <label htmlFor="artikler-kategori" className="mb-1 block text-sm font-semibold">
              {t("category")}
            </label>
            <Select id="artikler-kategori" name="kategori" defaultValue={category ?? ""}>
              <option value="">{t("allCategories")}</option>
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name} ({c.count})
                </option>
              ))}
            </Select>
          </div>
        )}
        <div>
          <label htmlFor="artikler-sort" className="mb-1 block text-sm font-semibold">
            {t("sort")}
          </label>
          <Select id="artikler-sort" name="sortering" defaultValue={sort}>
            {ARTICLE_SORTS.map((s) => (
              <option key={s} value={s}>
                {sortLabel[s]}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit">{t("apply")}</Button>
      </form>
      <p className="mb-4 text-sm text-muted-foreground" aria-live="polite">
        {t("count", { count: total })}
      </p>
      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
          {t("empty")}
        </p>
      ) : (
        <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {items.map((a) => (
            <li key={a.id}>
              <ArticleCard article={a} headingLevel={2} />
            </li>
          ))}
        </ul>
      )}
      <Pagination
        page={page}
        totalPages={totalPages}
        basePath={basePath}
        params={{
          q: q || undefined,
          kategori: category,
          sortering: sort === "newest" ? undefined : sort,
        }}
      />
    </>
  );
}
