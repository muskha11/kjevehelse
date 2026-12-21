import { type NextFetchEvent, NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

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

const req = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost:3000${path}`, cookie ? { headers: { cookie } } : undefined);
const waitUntil = vi.fn();
const event = { waitUntil } as unknown as NextFetchEvent;

describe("proxy auth gate", () => {
  it("redirects anonymous visitors of /dashboard to login with a return path", async () => {
    const res = await proxy(req("/dashboard/konto"), event);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/logg-inn?neste=%2Fdashboard%2Fkonto",
    );
  });

  it("lets requests with the app's session cookie through", async () => {
    const res = await proxy(req("/dashboard", "kh.session_token=abc.def"), event);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("content-security-policy")).toContain("nonce-");
  });

  it("ignores cookies with another prefix", async () => {
    expect((await proxy(req("/admin", "better-auth.session_token=abc"), event)).status).toBe(307);
  });
});

describe("proxy redirects", () => {
  it("serves admin-managed redirects from the cached map and counts the hit", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === "POST"
        ? new Response(null, { status: 204 })
        : Response.json({
            redirects: [
              { fromPath: "/gammel-side", toPath: "/kunnskap", permanent: true },
              { fromPath: "/kampanje", toPath: "https://example.no/", permanent: false },
            ],
          }),
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      const res = await proxy(req("/gammel-side/?utm_source=nyhetsbrev"), event);
      expect(res.status).toBe(308);
      expect(res.headers.get("location")).toBe(
        "http://localhost:3000/kunnskap?utm_source=nyhetsbrev",
      );
      expect(waitUntil).toHaveBeenCalled();

      const external = await proxy(req("/kampanje"), event);
      expect(external.status).toBe(307);
      expect(external.headers.get("location")).toBe("https://example.no/");

      const malformed = await proxy(req("/%E0%A4%A"), event);
      expect(malformed.status).toBe(200);

      const normal = await proxy(req("/kunnskap"), event);
      expect(normal.headers.get("location")).toBeNull();
      // One map fetch serves all lookups.
      expect(fetchMock.mock.calls.filter(([, init]) => init?.method !== "POST")).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
