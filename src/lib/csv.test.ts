import { describe, expect, it } from "vitest";

import { csvCell, toCsv } from "./csv";

describe("csv", () => {
  it("quotes separators, quotes and newlines", () => {
    expect(csvCell('Si "hei"; nå')).toBe('"Si ""hei""; nå"');
    expect(csvCell("a\nb")).toBe('"a\nb"');
  });

  it("neutralises spreadsheet formulas", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell("+47 999")).toBe("'+47 999");
    expect(csvCell("@sum")).toBe("'@sum");
    expect(csvCell(-3)).toBe("-3");
  });

  it("writes BOM, header and CRLF rows", () => {
    expect(toCsv(["a", "b"], [[1, null]])).toBe("\uFEFFa;b\r\n1;\r\n");
  });
});
