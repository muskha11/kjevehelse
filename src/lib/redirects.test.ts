import { describe, expect, it } from "vitest";

import { chainError, decodePath, normalisePath, redirectSchema, redirectTarget } from "./redirects";

describe("redirects", () => {
  it("normalises lookup paths", () => {
    expect(normalisePath("/gammel-side/?utm=1")).toBe("/gammel-side");
    expect(normalisePath("//a//b/")).toBe("/a/b");
  });

  it("accepts internal paths and https targets only", () => {
    const ok = (toPath: string) =>
      redirectSchema.safeParse({ fromPath: "/gammel", toPath, permanent: true }).success;
    expect(ok("/ny")).toBe(true);
    expect(ok("https://example.no/side")).toBe(true);
    expect(ok("http://example.no")).toBe(false);
    expect(ok("//evil.example")).toBe(false);
    expect(ok("javascript:alert(1)")).toBe(false);
  });

  it("refuses reserved sources, the front page and self-loops", () => {
    const err = (fromPath: string, toPath = "/x") =>
      redirectSchema.safeParse({ fromPath, toPath, permanent: true }).error?.issues[0]?.message;
    expect(err("/admin/brukere")).toBe("admin.redirects.errors.reserved");
    expect(err("/api/health")).toBe("admin.redirects.errors.reserved");
    expect(err("/")).toBe("admin.redirects.errors.from");
    expect(err("/a", "/a/")).toBe("admin.redirects.errors.loop");
  });

  it("refuses chains and duplicates", () => {
    const existing = [{ fromPath: "/b", toPath: "/c" }];
    expect(chainError({ fromPath: "/a", toPath: "/b" }, existing)).toBe("chainTo");
    expect(chainError({ fromPath: "/c", toPath: "/d" }, existing)).toBe("chainFrom");
    expect(chainError({ fromPath: "/b", toPath: "/d" }, existing)).toBe("duplicate");
    expect(chainError({ fromPath: "/x", toPath: "/y" }, existing)).toBeNull();
  });
});

describe("redirectTarget", () => {
  it("keeps the query string for internal targets without their own", () => {
    expect(redirectTarget("/kunnskap", "?utm_source=nyhetsbrev")).toBe(
      "/kunnskap?utm_source=nyhetsbrev",
    );
    expect(redirectTarget("/kunnskap", "")).toBe("/kunnskap");
    expect(redirectTarget("/kunnskap?a=1", "?b=2")).toBe("/kunnskap?a=1");
  });

  it("uses external targets as they are", () => {
    expect(redirectTarget("https://example.no/", "?a=1")).toBe("https://example.no/");
  });
});

describe("decodePath", () => {
  it("decodes escapes and tolerates malformed ones", () => {
    expect(decodePath("/s%C3%B8vn")).toBe("/søvn");
    expect(decodePath("/%E0%A4%A")).toBe("/%E0%A4%A");
  });
});
