import { describe, expect, it } from "vitest";
import { dayTypeColumns, dayTypesFor, programInputFromPlan, sameProgramExercises } from "./program";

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
      focus: "muscle",
    });
  });

  it("carries the plan's training focus (Phase 19); missing or unknown means 'muscle'", () => {
    expect(programInputFromPlan({ ...plan, training_focus: "strength" }, "advanced").focus).toBe("strength");
    expect(programInputFromPlan({ ...plan, training_focus: "fat_loss" }, "advanced").focus).toBe("fat_loss");
    expect(programInputFromPlan({ ...plan, training_focus: "yoga" }, "advanced").focus).toBe("muscle");
    expect(programInputFromPlan({ ...plan, training_focus: null }, "advanced").focus).toBe("muscle");
  });

  it("falls back to beginner when experience is missing", () => {
    expect(programInputFromPlan(plan, null).experience).toBe("beginner");
    expect(programInputFromPlan(plan, "guru").experience).toBe("beginner");
  });

  it("rejects an unknown goal", () => {
    expect(() => programInputFromPlan({ ...plan, goal: "bulk" }, "beginner")).toThrow(RangeError);
  });
});

describe("sameProgramExercises (Phase 19)", () => {
  const built = {
    sessions: [
      { dayOfWeek: 1, exercises: [{ slug: "push-up" }, { slug: "bodyweight-squat" }] },
      { dayOfWeek: 3, exercises: [{ slug: "wall-sit" }] },
    ],
  };
  const stored = (slugs: Record<number, string[]>) =>
    Object.entries(slugs).map(([day, list]) => ({ day_of_week: Number(day), exercises: list.map((exercise_slug) => ({ exercise_slug })) }));

  it("is true when every day has the same exercises in the same order", () => {
    expect(sameProgramExercises(built, stored({ 3: ["wall-sit"], 1: ["push-up", "bodyweight-squat"] }))).toBe(true);
  });

  it("is false when an exercise, the order or a day differs", () => {
    expect(sameProgramExercises(built, stored({ 1: ["push-up", "goblet-squat"], 3: ["wall-sit"] }))).toBe(false);
    expect(sameProgramExercises(built, stored({ 1: ["bodyweight-squat", "push-up"], 3: ["wall-sit"] }))).toBe(false);
    expect(sameProgramExercises(built, stored({ 1: ["push-up", "bodyweight-squat"], 4: ["wall-sit"] }))).toBe(false);
    expect(sameProgramExercises(built, stored({ 1: ["push-up", "bodyweight-squat"] }))).toBe(false);
  });
});
