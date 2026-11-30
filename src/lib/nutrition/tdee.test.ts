import { describe, expect, it } from "vitest";
import { calcTDEE } from "./tdee";

describe("calcTDEE", () => {
  it.each([
    ["sedentary", 1.2],
    ["light", 1.375],
    ["moderate", 1.55],
    ["very_active", 1.725],
  ] as const)("%s multiplies BMR by %s", (level, mult) => {
    expect(calcTDEE(1780, level)).toBeCloseTo(1780 * mult, 5);
  });

  it("rejects non-positive BMR", () => {
    expect(() => calcTDEE(0, "light")).toThrow(RangeError);
  });

  it("rejects unknown activity level", () => {
    // @ts-expect-error testing runtime guard
    expect(() => calcTDEE(1500, "athlete")).toThrow(RangeError);
  });
});
