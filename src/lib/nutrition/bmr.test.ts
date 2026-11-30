import { describe, expect, it } from "vitest";
import { ageFromDob, calcBMR } from "./bmr";

describe("calcBMR (Mifflin-St Jeor)", () => {
  it("male: 10w + 6.25h - 5a + 5", () => {
    expect(calcBMR("male", 80, 180, 30)).toBeCloseTo(1780, 5);
  });

  it("female: 10w + 6.25h - 5a - 161", () => {
    expect(calcBMR("female", 60, 165, 25)).toBeCloseTo(1345.25, 5);
  });

  it("handles very low age (13)", () => {
    expect(calcBMR("male", 50, 160, 13)).toBeCloseTo(500 + 1000 - 65 + 5, 5);
  });

  it("handles very high age (100)", () => {
    expect(calcBMR("male", 70, 170, 100)).toBeCloseTo(1267.5, 5);
  });

  it("handles extreme high weight (250 kg)", () => {
    expect(calcBMR("male", 250, 190, 40)).toBeCloseTo(3492.5, 5);
  });

  it("handles extreme low weight (40 kg)", () => {
    expect(calcBMR("female", 40, 150, 20)).toBeCloseTo(1076.5, 5);
  });

  it.each([
    [0, 170, 30],
    [-5, 170, 30],
    [70, 0, 30],
    [70, 170, -1],
    [Number.NaN, 170, 30],
    [70, Number.POSITIVE_INFINITY, 30],
  ])("rejects invalid input w=%s h=%s a=%s", (w, h, a) => {
    expect(() => calcBMR("male", w, h, a)).toThrow(RangeError);
  });
});

describe("ageFromDob", () => {
  it("counts completed years only", () => {
    expect(ageFromDob("1996-12-02", "2026-12-01")).toBe(29);
    expect(ageFromDob("1996-12-01", "2026-12-01")).toBe(30);
    expect(ageFromDob("1996-06-15", "2026-12-01")).toBe(30);
  });

  it("handles Feb 29 birthdays in non-leap years", () => {
    expect(ageFromDob("2000-02-29", "2027-02-28")).toBe(26);
    expect(ageFromDob("2000-02-29", "2027-03-01")).toBe(27);
  });

  it("rejects dates in the future and malformed dates", () => {
    expect(() => ageFromDob("2030-01-01", "2026-12-01")).toThrow(RangeError);
    expect(() => ageFromDob("not-a-date", "2026-12-01")).toThrow(RangeError);
  });
});
