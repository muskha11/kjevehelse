import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Breadcrumbs } from "@/components/content/breadcrumbs";
import { ProfessionalCard } from "@/components/professionals/professional-card";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { Input, Select } from "@/components/ui/input";
import { Pagination, parsePage } from "@/components/ui/pagination";
import { PROFESSIONS, type ProfessionValue } from "@/lib/professions";
import { param } from "@/lib/search-params";
import { pageMetadata } from "@/lib/seo";
import { recordView } from "@/server/analytics";
import { listProfessionals } from "@/server/queries/professionals";

export async function generateMetadata({
  searchParams,
}: PageProps<"/fagpersoner">): Promise<Metadata> {
  const sp = await searchParams;
  const t = await getTranslations("directory");
  return pageMetadata({
    title: t("title"),
    description: t("lead"),
    path: "/fagpersoner",
    noindex: Boolean(param(sp.q) || param(sp.yrke) || param(sp.side)),
  });
}

export default async function DirectoryPage({ searchParams }: PageProps<"/fagpersoner">) {
  const sp = await searchParams;
  const q = param(sp.q);
  const yrke = param(sp.yrke);
  const profession = (PROFESSIONS as readonly string[]).includes(yrke)
    ? (yrke as ProfessionValue)
    : undefined;
  const page = parsePage(sp.side);
  const [t, result] = await Promise.all([
    getTranslations(),
    listProfessionals({ q: q || undefined, profession, page }),
  ]);
  await recordView("/fagpersoner");
  return (
    <Container className="py-10">
      <Breadcrumbs items={[{ name: t("directory.title"), href: "/fagpersoner" }]} />
      <header className="mb-8 max-w-3xl">
        <h1 className="text-3xl md:text-4xl">{t("directory.title")}</h1>
        <p className="mt-4 text-xl text-muted-foreground">{t("directory.lead")}</p>
      </header>
      <form
        method="get"
        action="/fagpersoner"
        role="search"
        className="mb-8 grid gap-4 rounded-xl border border-border bg-surface p-4 md:grid-cols-[2fr_1fr_auto] md:items-end"
      >
        <div>
          <label htmlFor="fagpersoner-q" className="mb-1 block text-sm font-semibold">
            {t("directory.searchLabel")}
          </label>
          <Input id="fagpersoner-q" name="q" type="search" defaultValue={q} />
        </div>
        <div>
          <label htmlFor="fagpersoner-yrke" className="mb-1 block text-sm font-semibold">
            {t("directory.profession")}
          </label>
          <Select id="fagpersoner-yrke" name="yrke" defaultValue={profession ?? ""}>
            <option value="">{t("directory.allProfessions")}</option>
            {PROFESSIONS.map((p) => (
              <option key={p} value={p}>
                {t(`professions.${p}`)}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit">{t("directory.apply")}</Button>
      </form>
      <p className="mb-4 text-sm text-muted-foreground" aria-live="polite">
        {t("directory.count", { count: result.total })}
      </p>
      {result.items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
          {t("directory.empty")}
        </p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {result.items.map((p) => (
            <li key={p.slug}>
              <ProfessionalCard p={p} />
            </li>
          ))}
        </ul>
      )}
      <Pagination
        page={page}
        totalPages={result.totalPages}
        basePath="/fagpersoner"
        params={{ q: q || undefined, yrke: profession }}
      />
      <p className="mt-10 max-w-3xl text-sm text-muted-foreground">{t("directory.notice")}</p>
    </Container>
  );
}
