import "server-only";

import type { Prisma } from "@/generated/prisma/client";

export const USER_FILTERS = [
  "all",
  "ADMIN",
  "EDITOR",
  "DENTIST",
  "PENDING_PROFESSIONAL",
  "SUSPENDED",
] as const;
export type UserFilter = (typeof USER_FILTERS)[number];
export const USERS_PAGE_SIZE = 50;

export function userFilterWhere(filter: UserFilter, q: string): Prisma.UserWhereInput {
  return {
    deletedAt: null,
    ...(filter === "SUSPENDED"
      ? { status: "SUSPENDED" }
      : filter !== "all"
        ? { role: filter }
        : {}),
    ...(q && {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
      ],
    }),
  };
}

export const userRowSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  emailVerified: true,
  twoFactorEnabled: true,
  createdAt: true,
  profile: { select: { slug: true } },
  sessions: { orderBy: { updatedAt: "desc" }, take: 1, select: { updatedAt: true } },
  _count: { select: { articles: true } },
} as const satisfies Prisma.UserSelect;
