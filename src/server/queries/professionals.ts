import "server-only";

import { unstable_cache } from "next/cache";

import type { Prisma } from "@/generated/prisma/client";
import type { DocNode } from "@/lib/editor/schema";
import type { ProfessionValue } from "@/lib/professions";
import type { RenderImage } from "@/lib/media-variants";

import { TAGS } from "../cache-tags";
import { db } from "../db";
import { type ArticleCardData, cardSelect, publicArticleWhere, toCard } from "./articles";
import { readDoc } from "./doc";
import { getMediaMap } from "./media";

/** A profile is public only for approved, active professionals who chose to be visible. */
export const publicProfileWhere = {
  visible: true,
  user: { status: "APPROVED", deletedAt: null, role: { in: ["DENTIST", "EDITOR", "ADMIN"] } },
} as const satisfies Prisma.ProfessionalProfileWhereInput;

export const DIRECTORY_PAGE_SIZE = 24;

export type ProfessionalCard = {
  slug: string;
  name: string;
  profession: ProfessionValue;
  title: string | null;
  workplace: string | null;
  city: string | null;
  specialties: string[];
  photo: RenderImage | null;
};

const cardSelectProfile = {
  slug: true,
  profession: true,
  title: true,
  workplace: true,
  city: true,
  specialties: true,
  photoId: true,
  user: { select: { name: true } },
} as const satisfies Prisma.ProfessionalProfileSelect;

async function toCards(
  rows: Prisma.ProfessionalProfileGetPayload<{ select: typeof cardSelectProfile }>[],
): Promise<ProfessionalCard[]> {
  const photos = await getMediaMap(rows.flatMap((r) => (r.photoId ? [r.photoId] : [])));
  return rows.map((r) => {
    const photo = r.photoId ? photos.get(r.photoId) : undefined;
    return {
      slug: r.slug,
      name: r.user.name,
      profession: r.profession,
      title: r.title,
      workplace: r.workplace,
      city: r.city,
      specialties: r.specialties,
      photo: photo?.kind === "IMAGE" ? photo : null,
    };
  });
}

export async function listProfessionals(params: {
  q?: string;
  profession?: ProfessionValue;
  page: number;
}) {
  const where: Prisma.ProfessionalProfileWhereInput = {
    ...publicProfileWhere,
    ...(params.profession && { profession: params.profession }),
    ...(params.q && {
      OR: [
        { user: { name: { contains: params.q, mode: "insensitive" } } },
        { workplace: { contains: params.q, mode: "insensitive" } },
        { clinicName: { contains: params.q, mode: "insensitive" } },
        { city: { contains: params.q, mode: "insensitive" } },
        { specialties: { has: params.q } },
      ],
    }),
  };
  const [total, rows] = await Promise.all([
    db.professionalProfile.count({ where }),
    db.professionalProfile.findMany({
      where,
      orderBy: { user: { name: "asc" } },
      skip: (params.page - 1) * DIRECTORY_PAGE_SIZE,
      take: DIRECTORY_PAGE_SIZE,
      select: cardSelectProfile,
    }),
  ]);
  return { total, totalPages: Math.ceil(total / DIRECTORY_PAGE_SIZE), items: await toCards(rows) };
}

/** Homepage teaser: professionals with the most published articles first. */
/** Admin-picked professionals (by user id, in that order) first, then the most active ones. */
export const getFeaturedProfessionals = unstable_cache(
  async (limit: number, pickedUserIds: string[] = []) => {
    const picked = pickedUserIds.length
      ? await db.professionalProfile.findMany({
          where: { ...publicProfileWhere, userId: { in: pickedUserIds } },
          select: { ...cardSelectProfile, userId: true },
        })
      : [];
    picked.sort((a, b) => pickedUserIds.indexOf(a.userId) - pickedUserIds.indexOf(b.userId));
    const rest =
      picked.length < limit
        ? await db.professionalProfile.findMany({
            where: { ...publicProfileWhere, userId: { notIn: picked.map((p) => p.userId) } },
            orderBy: [{ user: { articles: { _count: "desc" } } }, { createdAt: "asc" }],
            take: limit - picked.length,
            select: { ...cardSelectProfile, userId: true },
          })
        : [];
    return toCards([...picked, ...rest].slice(0, limit));
  },
  ["featured-professionals"],
  { tags: [TAGS.professionals], revalidate: 3600 },
);

export type ProfessionalDetail = ProfessionalCard & {
  hprNumber: string | null;
  bio: DocNode | null;
  education: string | null;
  yearsExperience: number | null;
  clinicName: string | null;
  clinicAddress: string | null;
  website: string | null;
  bookingUrl: string | null;
  languages: string[];
  links: { label: string; url: string }[];
  articles: ArticleCardData[];
};

function safeLinks(value: unknown): { label: string; url: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((l: unknown) => {
    if (!l || typeof l !== "object") return [];
    const { label, url } = l as { label?: unknown; url?: unknown };
    return typeof label === "string" && typeof url === "string" && /^https?:\/\//.test(url)
      ? [{ label, url }]
      : [];
  });
}

const httpOnly = (u: string | null) => (u && /^https?:\/\//.test(u) ? u : null);

export function getProfessional(slug: string) {
  return unstable_cache(
    async (): Promise<ProfessionalDetail | null> => {
      const p = await db.professionalProfile.findFirst({
        where: { ...publicProfileWhere, slug },
        include: { user: { select: { id: true, name: true } } },
      });
      if (!p) return null;
      const [card] = await toCards([{ ...p, user: { name: p.user.name } }]);
      const articles = await db.article.findMany({
        where: { ...publicArticleWhere, authorId: p.user.id },
        orderBy: { publishedAt: "desc" },
        take: 12,
        select: cardSelect,
      });
      return {
        ...card!,
        hprNumber: p.hprNumber,
        bio: p.bio ? readDoc(p.bio, `profile:${p.slug}`, true) : null,
        education: p.education,
        yearsExperience: p.yearsExperience,
        clinicName: p.clinicName,
        clinicAddress: p.clinicAddress,
        website: httpOnly(p.website),
        bookingUrl: httpOnly(p.bookingUrl),
        languages: p.languages,
        links: safeLinks(p.links),
        articles: articles.map(toCard).filter((a): a is ArticleCardData => a !== null),
      };
    },
    ["professional", slug],
    { tags: [TAGS.professionals, TAGS.professional(slug)], revalidate: 3600 },
  )();
}
