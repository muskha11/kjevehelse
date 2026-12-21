import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const isProd = process.env.NODE_ENV === "production";

/**
 * Security headers that do not depend on the request. The Content-Security-Policy
 * needs a per-request nonce and is therefore set in src/proxy.ts.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=()",
  },
  ...(isProd
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
];

function publicMediaPattern(): URL[] {
  const raw = process.env.S3_PUBLIC_URL;
  if (!raw) return [];
  try {
    return [new URL(`${raw.replace(/\/$/, "")}/**`)];
  } catch {
    return [];
  }
}

const nextConfig: NextConfig = {
  // Cache Components / PPR are off on purpose: see docs/DECISIONS.md D12.
  cacheComponents: false,
  output: "standalone",
  poweredByHeader: false,
  // Re-enabled at the end of phase 3, once every linked route exists (docs/PROGRESS.md).
  typedRoutes: false,
  serverExternalPackages: ["@node-rs/argon2", "sharp", "pg", "pg-boss", "pino"],
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: publicMediaPattern(),
    deviceSizes: [320, 480, 640, 768, 1024, 1280, 1536, 1920],
  },
  experimental: {
    // Enables forbidden() → app/forbidden.tsx (403) for authorization failures on pages.
    authInterrupts: true,
    // Allows professional documents (≤ 10 MB) on registration; media uses presigned uploads.
    serverActions: { bodySizeLimit: "12mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);
