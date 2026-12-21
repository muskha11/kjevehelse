import "server-only";

import { env } from "@/env";

/**
 * Verifies a Cloudflare Turnstile token. The only outbound request is to Cloudflare's fixed
 * siteverify endpoint (no user-controlled URL). Returns false on any error (fail closed).
 */
export async function verifyTurnstile(
  token: string | null | undefined,
  ip: string,
): Promise<boolean> {
  if (!token || token.length > 2048) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({
        secret: env.TURNSTILE_SECRET_KEY,
        response: token,
        remoteip: ip,
      }),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}
