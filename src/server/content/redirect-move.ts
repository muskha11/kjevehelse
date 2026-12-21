import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { chainError, normalisePath } from "@/lib/redirects";

/**
 * Keeps old links working when public content moves from `oldPath` to `newPath`:
 * drops redirects away from the new address, retargets redirects to the old address, and adds
 * old → new. Never creates chains. Call inside the transaction that changes the slug.
 */
export async function recordMove(tx: Prisma.TransactionClient, oldPath: string, newPath: string) {
  if (oldPath === newPath) return;
  await tx.redirect.deleteMany({ where: { fromPath: normalisePath(newPath) } });
  await tx.redirect.updateMany({ where: { toPath: oldPath }, data: { toPath: newPath } });
  const existing = await tx.redirect.findMany({ select: { fromPath: true, toPath: true } });
  if (!chainError({ fromPath: oldPath, toPath: newPath }, existing)) {
    await tx.redirect.create({ data: { fromPath: oldPath, toPath: newPath, permanent: true } });
  }
}
