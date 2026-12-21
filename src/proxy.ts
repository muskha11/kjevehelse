import { getSessionCookie } from "better-auth/cookies";

import { AUTH_COOKIE_PREFIX } from "@/lib/auth-cookie";
import { countHit, findRedirect } from "@/lib/redirect-cache";
import { type NextFetchEvent, NextResponse, type NextRequest } from "next/server";

/**
 * Runs before every page request:
 *  1. Generates a per-request CSP nonce (docs/DECISIONS.md D12).
 *  2. Coarse auth gate for /dashboard and /admin (cookie presence only). The real
 *     authorization happens server-side in every page/action via the policy layer.
 *  3. Admin-managed redirects (in-memory map, see src/lib/redirect-cache.ts).
 */

const isDev = process.env.NODE_ENV !== "production";

function origin(url: string | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
}

export function buildCsp(nonce: string): string {
  const media = origin(process.env.S3_PUBLIC_URL);
  const s3 = origin(process.env.S3_ENDPOINT);
  const plausible = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN ? "https://plausible.io" : "";
  const turnstile = "https://challenges.cloudflare.com";

  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(isDev ? ["'unsafe-eval'"] : []),
    ],
    // Inline style *attributes* are used by Radix positioning and next/image placeholders;
    // no user-controlled CSS is ever rendered (see docs/SECURITY_REVIEW.md).
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", media].filter(Boolean),
    "media-src": ["'self'", "blob:", media].filter(Boolean),
    "font-src": ["'self'"],
    "connect-src": ["'self'", s3, media, turnstile, plausible, ...(isDev ? ["ws:"] : [])].filter(
      Boolean,
    ),
    "frame-src": ["https://www.youtube-nocookie.com", "https://player.vimeo.com", turnstile],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "manifest-src": ["'self'"],
  };

  const parts = Object.entries(directives).map(([k, v]) => `${k} ${[...new Set(v)].join(" ")}`);
  if (!isDev) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

const PROTECTED_PREFIXES = ["/dashboard", "/admin"] as const;

export async function proxy(request: NextRequest, event: NextFetchEvent): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );

  if (!isProtected && pathname !== "/") {
    const hit = await findRedirect(pathname);
    if (hit) {
      event.waitUntil(countHit(hit.fromPath));
      const target = new URL(hit.toPath, request.url);
      // Keep campaign parameters etc. when redirecting within the site.
      if (hit.toPath.startsWith("/") && !target.search) target.search = search;
      return NextResponse.redirect(target, hit.permanent ? 308 : 307);
    }
  }

  if (isProtected) {
    if (!getSessionCookie(request, { cookiePrefix: AUTH_COOKIE_PREFIX })) {
      const login = new URL("/logg-inn", request.url);
      login.searchParams.set("neste", `${pathname}${search}`);
      return NextResponse.redirect(login);
    }
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  requestHeaders.set("x-pathname", pathname);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Pages only: skip API routes, Next internals, metadata files and static assets.
      source:
        "/((?!api|_next/static|_next/image|favicon.ico|icon|apple-icon|robots.txt|sitemap|rss.xml|.*\\.(?:png|jpg|jpeg|webp|avif|svg|ico|txt|xml|woff2?)$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
