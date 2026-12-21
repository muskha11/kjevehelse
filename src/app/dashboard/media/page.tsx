import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { MediaLibrary } from "@/components/media/media-library";
import { Pagination } from "@/components/ui/pagination";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { param, oneOf } from "@/lib/search-params";
import { isStaff, requireUser } from "@/server/auth/session";
import { quotaUsage } from "@/server/media/library";
import { authorize } from "@/server/policy";
import { listMedia } from "@/server/queries/media";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("mediaLibrary");
  return { title: t("title") };
}

const KINDS = ["", "IMAGE", "VIDEO", "CAPTION"] as const;

export default async function MediaPage({ searchParams }: PageProps<"/dashboard/media">) {
  const user = await requireUser("/dashboard/media");
  authorize(user, { action: "media:upload" });
  const sp = await searchParams;
  const kind = oneOf(sp.type, KINDS, "") || undefined;
  const q = param(sp.q) || undefined;
  const page = Math.max(1, Number(param(sp.side)) || 1);
  const all = isStaff(user) && param(sp.visning) === "alle";
  const [t, result, quota] = await Promise.all([
    getTranslations("mediaLibrary"),
    listMedia({ ownerId: all ? null : user.id, kind, q, page }),
    isStaff(user) ? null : quotaUsage(user.id),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl">{t("title")}</h1>
        <p className="mt-2 max-w-prose text-muted-foreground">{t("lead")}</p>
      </div>
      <form
        method="get"
        className="flex flex-wrap items-end gap-3"
        role="search"
        aria-label={t("filter")}
      >
        <div>
          <label htmlFor="media-q" className="mb-1.5 block text-sm font-semibold">
            {t("search")}
          </label>
          <Input id="media-q" name="q" type="search" defaultValue={q} />
        </div>
        <div>
          <label htmlFor="media-type" className="mb-1.5 block text-sm font-semibold">
            {t("typeLabel")}
          </label>
          <Select id="media-type" name="type" defaultValue={kind ?? ""}>
            <option value="">{t("kindAll")}</option>
            {KINDS.filter(Boolean).map((k) => (
              <option key={k} value={k}>
                {t(`kind.${k as "IMAGE"}`)}
              </option>
            ))}
          </Select>
        </div>
        {isStaff(user) && (
          <div>
            <label htmlFor="media-scope" className="mb-1.5 block text-sm font-semibold">
              {t("scope")}
            </label>
            <Select id="media-scope" name="visning" defaultValue={all ? "alle" : ""}>
              <option value="">{t("own")}</option>
              <option value="alle">{t("all")}</option>
            </Select>
          </div>
        )}
        <Button type="submit" variant="outline">
          {t("filter")}
        </Button>
      </form>
      <MediaLibrary items={result.items} quota={quota} showOwner={all} />
      <Pagination
        page={page}
        totalPages={result.pageCount}
        basePath="/dashboard/media"
        params={{ type: kind, q, visning: all ? "alle" : undefined }}
      />
    </div>
  );
}
