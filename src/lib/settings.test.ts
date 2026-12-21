import { describe, expect, it } from "vitest";

import { resolveSettings, SETTINGS_DEFAULTS } from "./settings";

describe("resolveSettings", () => {
  it("returns defaults when nothing is stored", () => {
    expect(resolveSettings("uploads", null)).toEqual(SETTINGS_DEFAULTS.uploads);
  });

  it("merges stored values over defaults", () => {
    expect(resolveSettings("uploads", { imageMaxMb: 5 }).imageMaxMb).toBe(5);
    expect(resolveSettings("uploads", { imageMaxMb: 5 }).videoMaxMb).toBe(
      SETTINGS_DEFAULTS.uploads.videoMaxMb,
    );
  });

  it("falls back to defaults when stored data is invalid", () => {
    expect(resolveSettings("uploads", { imageMaxMb: -1 })).toEqual(SETTINGS_DEFAULTS.uploads);
  });

  it("rejects javascript: links in homepage CTAs", () => {
    const stored = {
      ...SETTINGS_DEFAULTS.homepage,
      hero: { ...SETTINGS_DEFAULTS.homepage.hero, ctaHref: "javascript:alert(1)" },
    };
    expect(resolveSettings("homepage", stored).hero.ctaHref).toBe("/kunnskap");
  });
});
