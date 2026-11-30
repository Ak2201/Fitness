import { describe, expect, it } from "vitest";
import { checkSafety } from "./safety";

const base = { calories: 2000, sex: "male" as const, ageYears: 30, weeklyRateKg: 0.5, weightKg: 80 };

describe("checkSafety", () => {
  it("returns no flags for a reasonable plan", () => {
    expect(checkSafety(base)).toEqual([]);
  });

  it("flags calories below the male minimum (1500) without clamping", () => {
    expect(checkSafety({ ...base, calories: 1450 })).toContain("BELOW_SAFE_MINIMUM");
  });

  it("flags calories below the female minimum (1200)", () => {
    expect(checkSafety({ ...base, sex: "female", calories: 1150 })).toContain("BELOW_SAFE_MINIMUM");
    expect(checkSafety({ ...base, sex: "female", calories: 1250 })).not.toContain("BELOW_SAFE_MINIMUM");
  });

  it("exactly at the minimum is not flagged", () => {
    expect(checkSafety({ ...base, calories: 1500 })).not.toContain("BELOW_SAFE_MINIMUM");
  });

  it("flags weekly change above 1% of body weight", () => {
    expect(checkSafety({ ...base, weeklyRateKg: 0.9 })).toContain("AGGRESSIVE_RATE");
    expect(checkSafety({ ...base, weeklyRateKg: 0.8 })).not.toContain("AGGRESSIVE_RATE");
  });

  it("flags under-18 users", () => {
    expect(checkSafety({ ...base, ageYears: 17 })).toContain("UNDER_18");
    expect(checkSafety({ ...base, ageYears: 18 })).not.toContain("UNDER_18");
  });
});
