import { describe, expect, it } from "vitest";
import { targetWeightFromBodyFat } from "./targets";

describe("targetWeightFromBodyFat", () => {
  it("keeps lean mass constant", () => {
    // lean = 80 * 0.75 = 60; 60 / 0.85 = 70.588
    expect(targetWeightFromBodyFat(80, 25, 15)).toBe(70.6);
  });

  it("higher target body fat -> higher weight", () => {
    expect(targetWeightFromBodyFat(60, 12, 15)).toBeCloseTo(62.1, 1);
  });

  it("rejects impossible percentages", () => {
    expect(() => targetWeightFromBodyFat(80, 25, 100)).toThrow(RangeError);
    expect(() => targetWeightFromBodyFat(80, -1, 15)).toThrow(RangeError);
  });
});
