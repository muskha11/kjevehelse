import { describe, expect, it, vi } from "vitest";

vi.mock("@/env", () => ({ env: { APP_URL: "https://kjevehelse.no", NODE_ENV: "production" } }));

const { isIndexableHost } = await import("./robots");

describe("isIndexableHost", () => {
  it("indexes only the production host", () => {
    expect(isIndexableHost("https://kjevehelse.no", "production")).toBe(true);
    expect(isIndexableHost("https://staging.kjevehelse.no", "production")).toBe(false);
    expect(isIndexableHost("http://localhost:3000", "production")).toBe(false);
    expect(isIndexableHost("https://kjevehelse.no", "development")).toBe(false);
  });
});
