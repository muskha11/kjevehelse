import "server-only";

import type { Route } from "next";
import { headers } from "next/headers";
import { notFound, permanentRedirect, redirect } from "next/navigation";

import { decodePath, normalisePath, redirectTarget } from "@/lib/redirects";

import { db } from "./db";
import { log } from "./log";

/**
 * Applies an admin-managed redirect for the current request, if one exists (D23). Runs only for
 * requests that would 404 (unmatched URLs via not-found.tsx, missing records via
 * redirectOrNotFound), so it costs one indexed query on misses and changes apply at once.
 * The proxy forwards the path and query as x-pathname / x-search.
 */
export async function applyRedirect(): Promise<void> {
  const h = await headers();
  const pathname = h.get("x-pathname");
  if (!pathname || pathname === "/") return;
  const fromPath = normalisePath(decodePath(pathname));
  const hit = await db.redirect
    .findUnique({ where: { fromPath }, select: { id: true, toPath: true, permanent: true } })
    .catch((err: unknown) => {
      log.error({ err }, "redirect lookup failed");
      return null;
    });
  if (!hit) return;
  await db.redirect
    .update({ where: { id: hit.id }, data: { hits: { increment: 1 } } })
    .catch(() => undefined);
  const target = redirectTarget(hit.toPath, h.get("x-search") ?? "") as Route;
  if (hit.permanent) permanentRedirect(target);
  redirect(target);
}

/**
 * For dynamic pages whose record is missing: a moved address redirects, anything else is a 404.
 * Must run in the page itself; once `notFound()` has been called the 404 status is already set.
 */
export async function redirectOrNotFound(): Promise<never> {
  await applyRedirect();
  notFound();
}
