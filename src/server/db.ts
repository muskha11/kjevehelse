import "server-only";

import { env } from "@/env";
import type { PrismaClient } from "@/generated/prisma/client";

import { createPrismaClient } from "./db-client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** Single Prisma client per process (reused across hot reloads in development). */
export const db: PrismaClient =
  globalForPrisma.prisma ??
  createPrismaClient(
    env.DATABASE_URL,
    env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  );

if (env.NODE_ENV !== "production") globalForPrisma.prisma = db;
