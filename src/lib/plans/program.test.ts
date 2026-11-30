import { describe, expect, it } from "vitest";
import { dayTypeColumns, dayTypesFor, programInputFromPlan } from "./program";

describe("dayTypesFor", () => {
  it("uses lifting days, so 7 training days splits as 6 lifting + 1 rest", () => {
    const seven = dayTypesFor({ calorieTarget: 2500, carbG: 300, trainingDays: 7, sex: "male" });
    expect(seven.shifted).toBe(true);
    expect(seven.training.calories).toBeGreaterThan(seven.rest.calories);
  });

  it("maps to plan columns", () => {
    const split = dayTypesFor({ calorieTarget: 2209, carbG: 271, trainingDays: 4, sex: "male" });
    expect(dayTypeColumns(split)).toEqual({
      training_day_calories: 2397,
      rest_day_calories: 1957,
      training_day_carb_g: 318,
      rest_day_carb_g: 208,
    });
  });
});

describe("programInputFromPlan", () => {
  const plan = { training_days: 4, minutes_per_session: 60, goal: "lose", cardio_types: ["walking", "zumba"] };

  it("rebuilds generator input and drops unknown cardio types", () => {
    expect(programInputFromPlan(plan, "advanced")).toEqual({
      trainingDays: 4,
      minutesPerSession: 60,
      goal: "lose",
      experience: "advanced",
      cardioTypes: ["walking"],
    });
  });

  it("falls back to beginner when experience is missing", () => {
    expect(programInputFromPlan(plan, null).experience).toBe("beginner");
    expect(programInputFromPlan(plan, "guru").experience).toBe("beginner");
  });

  it("rejects an unknown goal", () => {
    expect(() => programInputFromPlan({ ...plan, goal: "bulk" }, "beginner")).toThrow(RangeError);
  });
});
