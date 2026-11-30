import { describe, expect, it } from "vitest";
import { dayLabel, resolveDayParam } from "./dates";

describe("dayLabel", () => {
  it.each([
    ["2026-12-01", "Today"],
    ["2026-11-30", "Yesterday"],
    ["2026-12-02", "Tomorrow"],
    ["2026-11-27", "Fri, 27 Nov"],
  ])("%s -> %s", (d, label) => expect(dayLabel(d, "2026-12-01")).toBe(label));
});

describe("resolveDayParam", () => {
  it("accepts valid dates in range, else today", () => {
    expect(resolveDayParam("2026-11-20", "2026-12-01")).toBe("2026-11-20");
    expect(resolveDayParam("2026-12-05", "2026-12-01")).toBe("2026-12-01");
    expect(resolveDayParam("2024-01-01", "2026-12-01")).toBe("2026-12-01");
    expect(resolveDayParam("2026-02-30", "2026-12-01")).toBe("2026-12-01");
    expect(resolveDayParam(["2026-11-20"], "2026-12-01")).toBe("2026-12-01");
    expect(resolveDayParam(undefined, "2026-12-01")).toBe("2026-12-01");
  });
});
