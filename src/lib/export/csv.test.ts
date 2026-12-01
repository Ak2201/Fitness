import { unzipSync, strFromU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { buildExportZip, toCsv } from "./csv";

describe("toCsv", () => {
  it("writes a header from all keys and quotes only where needed", () => {
    expect(toCsv([{ a: 1, b: "x" }, { a: 2, c: true }])).toBe("a,b,c\r\n1,x,\r\n2,,true\r\n");
    expect(toCsv([{ name: 'Dal, "tadka"\nhome' }])).toBe('name\r\n"Dal, ""tadka""\nhome"\r\n');
  });
  it("nulls are empty, objects become JSON", () => {
    expect(toCsv([{ n: null, j: { x: 1 } }])).toBe('n,j\r\n,"{""x"":1}"\r\n');
  });
  it("text that a spreadsheet would run as a formula is neutralised", () => {
    expect(toCsv([{ name: "=HYPERLINK(1)" }, { name: "+1" }, { name: "@SUM" }, { name: "-x" }])).toBe("name\r\n'=HYPERLINK(1)\r\n'+1\r\n'@SUM\r\n'-x\r\n");
    expect(toCsv([{ change: -5 }])).toBe("change\r\n-5\r\n"); // real numbers stay numbers
  });
  it("drops user_id columns (every row is yours anyway)", () => {
    expect(toCsv([{ user_id: "u", w: 80 }])).toBe("w\r\n80\r\n");
  });
  it("an empty table still has no rows but is valid", () => {
    expect(toCsv([])).toBe("");
  });
});

describe("buildExportZip", () => {
  it("one CSV per table plus a README", () => {
    const zip = buildExportZip([{ name: "food_logs", rows: [{ name: "Oats", calories: 190 }] }, { name: "body_metrics", rows: [] }], "2026-12-02");
    const files = unzipSync(zip);
    expect(Object.keys(files).sort()).toEqual(["README.txt", "body_metrics.csv", "food_logs.csv"]);
    expect(strFromU8(files["food_logs.csv"])).toBe("name,calories\r\nOats,190\r\n");
    expect(strFromU8(files["README.txt"])).toMatch(/2026-12-02/);
  });
});
