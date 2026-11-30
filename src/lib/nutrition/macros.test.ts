import { describe, expect, it } from "vitest";
import { calcMacros } from "./macros";

describe("calcMacros", () => {
  it("lose: protein 2.0 g/kg, fat 25%, carbs remainder", () => {
    // protein 160 g (640 kcal); fat 2100*.25/9 = 58.3 -> 58 g (522 kcal); carbs (2100-640-522)/4 = 234.5 -> 235
    expect(calcMacros(2100, 80, "lose")).toEqual({
      proteinG: 160,
      fatG: 58,
      carbG: 235,
      flags: [],
    });
  });

  it("maintain: protein 1.8 g/kg, fat 30%", () => {
    // protein 108 g (432); fat 2400*.3/9 = 80 g (720); carbs (2400-432-720)/4 = 312
    expect(calcMacros(2400, 60, "maintain")).toEqual({
      proteinG: 108,
      fatG: 80,
      carbG: 312,
      flags: [],
    });
  });

  it("protein stays within 1.6–2.2 g/kg for every goal", () => {
    for (const goal of ["lose", "maintain", "gain"] as const) {
      const { proteinG } = calcMacros(2500, 75, goal);
      expect(proteinG / 75).toBeGreaterThanOrEqual(1.6);
      expect(proteinG / 75).toBeLessThanOrEqual(2.2);
    }
  });

  it("fat stays within 25–30% of calories", () => {
    for (const goal of ["lose", "maintain", "gain"] as const) {
      const { fatG } = calcMacros(2500, 75, goal);
      const pct = (fatG * 9) / 2500;
      expect(pct).toBeGreaterThanOrEqual(0.245);
      expect(pct).toBeLessThanOrEqual(0.305);
    }
  });

  it("flags (does not hide) a negative carb remainder", () => {
    // 250 kg on 1500 kcal: protein alone is 2000 kcal
    const r = calcMacros(1500, 250, "lose");
    expect(r.flags).toContain("CARBS_NEGATIVE");
    expect(r.carbG).toBe(0);
    expect(r.proteinG).toBe(500);
  });

  it("rejects invalid input", () => {
    expect(() => calcMacros(0, 70, "lose")).toThrow(RangeError);
    expect(() => calcMacros(2000, 0, "lose")).toThrow(RangeError);
  });
});
