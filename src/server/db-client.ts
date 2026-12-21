import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";

/**
 * Prisma client factory without the `server-only` guard, for Node entry points that run
 * outside Next.js (seed, worker, scripts). App code imports `db` from ./db instead.
 */
export function createPrismaClient(
  connectionString: string,
  log: ("warn" | "error")[] = ["error"],
) {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }), log });
}
