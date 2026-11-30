import { describe, expect, it } from "vitest";
import { appleWorkoutName, mapAppleWorkoutType } from "./appleTypes";
import { ACTIVITY_TYPES, estimateActivityKcal, INTENSITIES, MET_TABLE, metFor } from "./met";

describe("MET table", () => {
  it("has a value and Compendium code for every type and intensity", () => {
    for (const t of ACTIVITY_TYPES)
      for (const i of INTENSITIES) {
        const [met, code] = MET_TABLE[t][i];
        expect(met, `${t}/${i}`).toBeGreaterThan(1);
        expect(code).toMatch(/^\d{5}$/);
      }
  });

  it("never gets easier as intensity goes up", () => {
    for (const t of ACTIVITY_TYPES) {
      expect(metFor(t, "moderate")).toBeGreaterThanOrEqual(metFor(t, "light"));
      expect(metFor(t, "vigorous")).toBeGreaterThanOrEqual(metFor(t, "moderate"));
    }
  });

  it("uses the 2024 Compendium badminton values", () => {
    expect([metFor("badminton", "light"), metFor("badminton", "moderate"), metFor("badminton", "vigorous")]).toEqual([5.5, 7, 9]);
  });
});

describe("estimateActivityKcal", () => {
  it("counts calories above resting: (MET − 1) × kg × hours", () => {
    expect(estimateActivityKcal(7, 80, 60)).toBe(480); // competitive badminton, 1 h
    expect(estimateActivityKcal(3.8, 70, 30)).toBe(98); // 2.8 × 70 × 0.5
  });
  it("returns 0 for nonsense input", () => {
    expect(estimateActivityKcal(7, 0, 60)).toBe(0);
    expect(estimateActivityKcal(7, 80, -5)).toBe(0);
    expect(estimateActivityKcal(Number.NaN, 80, 60)).toBe(0);
  });
});

describe("Apple workout types", () => {
  it.each([
    ["HKWorkoutActivityTypeBadminton", "badminton"],
    ["HKWorkoutActivityTypeRunning", "running"],
    ["HKWorkoutActivityTypeHiking", "walking"],
    ["HKWorkoutActivityTypeFunctionalStrengthTraining", "strength"],
    ["HKWorkoutActivityTypeHighIntensityIntervalTraining", "hiit"],
    ["HKWorkoutActivityTypeTableTennis", "other"],
  ])("%s -> %s", (raw, type) => expect(mapAppleWorkoutType(raw)).toBe(type));

  it("makes readable names", () => {
    expect(appleWorkoutName("HKWorkoutActivityTypeFunctionalStrengthTraining")).toBe("Functional Strength Training");
    expect(appleWorkoutName("HKWorkoutActivityTypeHighIntensityIntervalTraining")).toBe("High Intensity Interval Training");
    expect(appleWorkoutName("HKWorkoutActivityTypeTableTennis")).toBe("Table Tennis");
  });
});
