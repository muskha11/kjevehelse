import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { Pagination, parsePage } from "@/components/admin/pagination";
import { PageHeader } from "@/components/app/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Prisma } from "@/generated/prisma/client";
import { cn } from "@/lib/utils";
import { requireStaff } from "@/server/auth/session";
import { db } from "@/server/db";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.professionals");
  return { title: t("title") };
}

const FILTERS = ["PENDING", "APPROVED", "REJECTED", "SUSPENDED", "ALL"] as const;
type Filter = (typeof FILTERS)[number];
const PAGE_SIZE = 25;

export default async function ProfessionalsPage({ searchParams }: PageProps<"/admin/fagpersoner">) {
  await requireStaff({ action: "profile:approve" });
  const sp = await searchParams;
  const [t, tStatus, tProf, format] = await Promise.all([
    getTranslations("admin.professionals"),
    getTranslations("admin.status"),
    getTranslations("professions"),
    getFormatter(),
  ]);
  const status: Filter = FILTERS.includes(sp.status as Filter) ? (sp.status as Filter) : "PENDING";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const page = parsePage(sp.side);

  const where: Prisma.UserWhereInput = {
    deletedAt: null,
    profile: { isNot: null },
    ...(status !== "ALL" && { status }),
    ...(q && {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
      ],
    }),
  };
  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: { createdAt: status === "PENDING" ? "asc" : "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        emailVerified: true,
        createdAt: true,
        profile: { select: { profession: true, city: true } },
      },
    }),
  ]);

  const badge = {
    PENDING: "warning",
    APPROVED: "success",
    REJECTED: "danger",
    SUSPENDED: "danger",
  } as const;

  return (
    <>
      <PageHeader title={t("title")} />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <nav aria-label={t("title")}>
          <ul className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <li key={f}>
                <Link
                  href={`/admin/fagpersoner?status=${f}`}
                  aria-current={f === status ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-full border border-input px-4 text-sm font-semibold no-underline",
                    f === status && "border-primary bg-primary text-primary-foreground",
                  )}
                >
                  {t(`filter.${f}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <form role="search" className="flex gap-2">
          <input type="hidden" name="status" value={status} />
          <label htmlFor="q" className="sr-only">
            {t("search")}
          </label>
          <Input
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder={t("search")}
            className="w-64"
          />
          <Button type="submit" variant="outline">
            {t("search")}
          </Button>
        </form>
      </div>

      {users.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
          {t("empty")}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-surface-sunken">
              <tr>
                <th scope="col" className="p-3">
                  {t("colName")}
                </th>
                <th scope="col" className="p-3">
                  {t("colEmail")}
                </th>
                <th scope="col" className="p-3">
                  {t("colProfession")}
                </th>
                <th scope="col" className="p-3">
                  {t("colCity")}
                </th>
                <th scope="col" className="p-3">
                  {t("colStatus")}
                </th>
                <th scope="col" className="p-3">
                  {t("colRegistered")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="p-3 font-medium">
                    <Link href={`/admin/fagpersoner/${u.id}`} className="text-primary">
                      {u.name}
                    </Link>
                  </td>
                  <td className="p-3">{u.email}</td>
                  <td className="p-3">{u.profile ? tProf(u.profile.profession) : "–"}</td>
                  <td className="p-3">{u.profile?.city ?? "–"}</td>
                  <td className="p-3">
                    <Badge variant={badge[u.status]}>{tStatus(u.status)}</Badge>
                    {!u.emailVerified && <Badge className="ml-2">{t("emailUnverified")}</Badge>}
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <time dateTime={u.createdAt.toISOString()}>
                      {format.dateTime(u.createdAt, { dateStyle: "medium" })}
                    </time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination
        page={page}
        totalPages={Math.ceil(total / PAGE_SIZE)}
        basePath="/admin/fagpersoner"
        params={{ status, q: q || undefined }}
      />
    </>
  );
}
