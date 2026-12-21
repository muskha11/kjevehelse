import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { buildCsp, proxy } from "./proxy";

describe("buildCsp", () => {
  const csp = buildCsp("abc123");

  it("uses the nonce with strict-dynamic and no unsafe-inline scripts", () => {
    const script = csp.split("; ").find((d) => d.startsWith("script-src")) ?? "";
    expect(script).toContain("'nonce-abc123'");
    expect(script).toContain("'strict-dynamic'");
    expect(script).not.toContain("'unsafe-inline'");
  });

  it("forbids framing, plugins and foreign base URIs", () => {
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
  });

  it("only allows privacy-enhanced video embeds and Turnstile as frames", () => {
    const frame = csp.split("; ").find((d) => d.startsWith("frame-src")) ?? "";
    expect(frame).toBe(
      "frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://challenges.cloudflare.com",
    );
  });
});

describe("proxy auth gate", () => {
  const req = (path: string, cookie?: string) =>
    new NextRequest(`http://localhost:3000${path}`, cookie ? { headers: { cookie } } : undefined);

  it("redirects anonymous visitors of /dashboard to login with a return path", () => {
    const res = proxy(req("/dashboard/konto"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/logg-inn?neste=%2Fdashboard%2Fkonto",
    );
  });

  it("lets requests with the app's session cookie through", () => {
    const res = proxy(req("/dashboard", "kh.session_token=abc.def"));
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("content-security-policy")).toContain("nonce-");
  });

  it("ignores cookies with another prefix", () => {
    expect(proxy(req("/admin", "better-auth.session_token=abc")).status).toBe(307);
  });
});
