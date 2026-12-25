import { describe, expect, it, vi } from "vitest";

vi.mock("@/env", () => ({ env: { APP_URL: "https://kjevehelse.no", NODE_ENV: "production" } }));

const { default: robots, isIndexableHost } = await import("./robots");

describe("isIndexableHost", () => {
  it("indexes only the production host", () => {
    expect(isIndexableHost("https://kjevehelse.no", "production")).toBe(true);
    expect(isIndexableHost("https://staging.kjevehelse.no", "production")).toBe(false);
    expect(isIndexableHost("http://localhost:3000", "production")).toBe(false);
    expect(isIndexableHost("https://kjevehelse.no", "development")).toBe(false);
  });
});

describe("robots", () => {
  it("declares the sitemap and how AI tools may use the content", () => {
    expect(robots()).toMatchObject({
      sitemap: "https://kjevehelse.no/sitemap.xml",
      rules: { other: { "Content-Signal": "search=yes, ai-input=yes, ai-train=no" } },
    });
  });
});
