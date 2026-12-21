import { describe, expect, it } from "vitest";

import { buildCsp } from "./proxy";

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
