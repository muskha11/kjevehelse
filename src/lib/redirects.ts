import { z } from "zod";

/** Admin-managed redirects: validation shared by the form and the proxy lookup. */

const RESERVED = /^\/(admin|dashboard|api|_next|logg-inn|registrer)(\/|$)/;

/** Path form used as the lookup key: no query/hash, no trailing slash, no double slashes. */
export function normalisePath(path: string): string {
  const p = path
    .trim()
    .split(/[?#]/)[0]!
    .replace(/\/{2,}/g, "/");
  return p.length > 1 ? p.replace(/\/$/, "") : p;
}

const fromPath = z
  .string()
  .trim()
  .max(300, "validation.tooLong")
  .transform(normalisePath)
  .refine((p) => /^\/[^\s<>"]*$/.test(p) && p !== "/", "admin.redirects.errors.from")
  .refine((p) => !RESERVED.test(p), "admin.redirects.errors.reserved");

const toPath = z
  .string()
  .trim()
  .max(500, "validation.tooLong")
  .refine((v) => {
    if (/^\/(?!\/)[^\s<>"]*$/.test(v)) return true;
    try {
      return new URL(v).protocol === "https:";
    } catch {
      return false;
    }
  }, "admin.redirects.errors.to");

export const redirectSchema = z
  .object({ fromPath, toPath, permanent: z.boolean() })
  .refine((r) => normalisePath(r.toPath) !== r.fromPath, {
    path: ["toPath"],
    message: "admin.redirects.errors.loop",
  });
export type RedirectInput = z.infer<typeof redirectSchema>;

/**
 * Chains (a → b → c) and cycles are refused: every redirect must land on a real page in one
 * hop. Returns the error key or null.
 */
export function chainError(
  input: { fromPath: string; toPath: string },
  existing: readonly { fromPath: string; toPath: string }[],
): "chainTo" | "chainFrom" | "duplicate" | null {
  if (existing.some((r) => r.fromPath === input.fromPath)) return "duplicate";
  if (
    input.toPath.startsWith("/") &&
    existing.some((r) => r.fromPath === normalisePath(input.toPath))
  ) {
    return "chainTo";
  }
  if (
    existing.some((r) => r.toPath.startsWith("/") && normalisePath(r.toPath) === input.fromPath)
  ) {
    return "chainFrom";
  }
  return null;
}
