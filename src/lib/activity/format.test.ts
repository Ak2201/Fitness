import { afterEach, describe, expect, it, vi } from "vitest";
import { activityDayLabel, formatCount } from "./format";

afterEach(() => vi.restoreAllMocks());

describe("activityDayLabel", () => {
  it("formats a calendar day the same everywhere (no locale or time zone involved)", () => {
    expect(activityDayLabel("2026-12-21")).toBe("Mon, 21 Dec");
    expect(activityDayLabel("2026-09-06")).toBe("Sun, 6 Sep");
    expect(activityDayLabel("2024-02-29")).toBe("Thu, 29 Feb");
    expect(activityDayLabel("2027-01-01")).toBe("Fri, 1 Jan");
  });

  it("ignores the runtime's own date formatting", () => {
    const spy = vi.spyOn(Date.prototype, "toLocaleDateString").mockReturnValue("lun. 21 déc.");
    expect(activityDayLabel("2026-12-21")).toBe("Mon, 21 Dec");
    expect(spy).not.toHaveBeenCalled();
  });

  it("returns the input for something that isn't a date", () => {
    expect(activityDayLabel("not-a-date")).toBe("not-a-date");
  });
});

describe("formatCount", () => {
  it("rounds and groups thousands with commas, whatever the device locale", () => {
    expect(formatCount(612.4)).toBe("612");
    expect(formatCount(9812)).toBe("9,812");
    expect(formatCount(123456.6)).toBe("123,457");
    expect(formatCount(0)).toBe("0");
  });
});
