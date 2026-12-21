import { describe, expect, it } from "vitest";

import { dateToOsloLocal, osloLocalToDate } from "./oslo-time";

describe("Oslo local time", () => {
  it("converts winter and summer time", () => {
    expect(osloLocalToDate("2027-01-15T09:00")?.toISOString()).toBe("2027-01-15T08:00:00.000Z");
    expect(osloLocalToDate("2027-07-15T09:00")?.toISOString()).toBe("2027-07-15T07:00:00.000Z");
  });

  it("round-trips", () => {
    for (const v of ["2027-03-28T03:30", "2027-10-31T12:15", "2027-12-31T23:59"]) {
      expect(dateToOsloLocal(osloLocalToDate(v)!)).toBe(v);
    }
  });

  it("rejects malformed input", () => {
    expect(osloLocalToDate("2027-01-15 09:00")).toBeNull();
    expect(osloLocalToDate("")).toBeNull();
  });
});
