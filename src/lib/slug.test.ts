import { describe, expect, it } from "vitest";

import { slugify, slugPattern } from "./slug";

describe("slugify", () => {
  it("transliterates Norwegian letters", () => {
    expect(slugify("Kjeveøvelser for små og store")).toBe("kjeveovelser-for-sma-og-store");
    expect(slugify("Ærlig talt: Årsaker")).toBe("aerlig-talt-arsaker");
  });

  it("strips diacritics, punctuation and repeated separators", () => {
    expect(slugify("  Café — «TMD» & søvn!!  ")).toBe("cafe-tmd-sovn");
  });

  it("truncates on a word boundary", () => {
    const slug = slugify("en veldig lang tittel som fortsetter og fortsetter i det uendelige", 30);
    expect(slug.length).toBeLessThanOrEqual(30);
    expect(slug.endsWith("-")).toBe(false);
    expect(slugPattern.test(slug)).toBe(true);
  });

  it("returns an empty string for input without letters or digits", () => {
    expect(slugify("!!!")).toBe("");
  });
});
