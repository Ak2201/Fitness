import { describe, expect, it } from "vitest";
import { dateInZone, isValidTimeZone } from "./zone";

describe("dateInZone", () => {
  const instant = new Date("2026-12-01T20:00:00Z");
  it("gives the local calendar date", () => {
    expect(dateInZone(instant, "Asia/Kolkata")).toBe("2026-12-02"); // 01:30 next day
    expect(dateInZone(instant, "America/Los_Angeles")).toBe("2026-12-01");
    expect(dateInZone(instant, "UTC")).toBe("2026-12-01");
  });
  it("falls back to UTC for missing or invalid zones", () => {
    expect(dateInZone(instant, undefined)).toBe("2026-12-01");
    expect(dateInZone(new Date("2026-12-01T23:30:00Z"), "Not/AZone")).toBe("2026-12-01");
  });
});

describe("isValidTimeZone", () => {
  it.each(["Asia/Kolkata", "Europe/London", "UTC"])("accepts %s", (tz) => expect(isValidTimeZone(tz)).toBe(true));
  it.each(["", "Mars/Olympus", "x".repeat(100), 5, null])("rejects %s", (tz) => expect(isValidTimeZone(tz)).toBe(false));
});
