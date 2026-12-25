import { describe, expect, it } from "vitest";

import { sitePath } from "./seo";

describe("sitePath", () => {
  const base = "https://kjevehelse.no";
  it("accepts paths and full addresses on the site", () => {
    expect(sitePath("/kunnskap/symptomer", base)).toBe("/kunnskap/symptomer");
    expect(sitePath("https://kjevehelse.no/artikler/a/?x=1#kilde-1", base)).toBe("/artikler/a");
  });
  it("refuses other sites, including look-alike forms", () => {
    expect(sitePath("https://example.no/artikler/a", base)).toBeNull();
    expect(sitePath("//example.no/artikler/a", base)).toBeNull();
    expect(sitePath("http://[", base)).toBeNull();
  });
});
