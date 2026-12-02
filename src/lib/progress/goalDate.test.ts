import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/nutrition";
import { describeGoalChange, projectGoalDate, type GoalDateInput } from "./goalDate";

const today = "2026-12-01";
// Plan: lose 80 → 72 kg at 0.5 kg/week (16 weeks), TDEE 2700, target 2150 (−550/day ≈ 0.5 kg/wk).
const base: GoalDateInput = {
  goal: "lose",
  currentWeightKg: 80,
  targetWeightKg: 72,
  plannedRateKg: 0.5,
  calorieTarget: 2150,
  tdee: 2700,
  originalTargetDate: "2027-03-23",
  today,
  recentDays: [],
  missedSessions: 0,
  weighIns: [],
};
const days = (n: number, intake: number, burned = 2700) =>
  Array.from({ length: n }, (_, i) => ({ date: addDays(today, -i), intake, burned }));

describe("projectGoalDate", () => {
  it("no logs yet → uses the plan's rate", () => {
    const p = projectGoalDate(base)!;
    expect(p.basis).toBe("plan");
    expect(p.rateKgPerWeek).toBe(0.5);
    expect(p.targetDate).toBe(addDays(today, 112)); // 8 kg / 0.5 = 16 weeks
    expect(p.reasons).toContainEqual({ code: "no_food_logged" });
  });

  it("eating 300 kcal over target moves the date later", () => {
    const p = projectGoalDate({ ...base, recentDays: days(10, 2450) })!;
    expect(p.basis).toBe("energy");
    // balance −250/day → 0.227 kg/week → 8 / 0.227 ≈ 35.2 weeks
    expect(p.rateKgPerWeek).toBeCloseTo(0.23, 2);
    expect(p.targetDate! > addDays(today, 112)).toBe(true);
    expect(p.reasons).toContainEqual({ code: "ate_more", kcal: 300 });
  });

  it("eating exactly the target keeps the plan's pace", () => {
    const p = projectGoalDate({ ...base, recentDays: days(10, 2150) })!;
    expect(p.rateKgPerWeek).toBeCloseTo(0.5, 1);
    expect(p.reasons.find((r) => r.code === "ate_more" || r.code === "ate_less")).toBeUndefined();
  });

  it("needs at least 3 logged days before food changes the projection", () => {
    expect(projectGoalDate({ ...base, recentDays: days(2, 3000) })!.basis).toBe("plan");
    expect(projectGoalDate({ ...base, recentDays: [...days(2, 3000), { date: "2026-11-20", intake: null, burned: 2700 }] })!.basis).toBe("plan");
  });

  it("missed sessions are reported as a reason", () => {
    const p = projectGoalDate({ ...base, missedSessions: 2 })!;
    expect(p.reasons).toContainEqual({ code: "missed_sessions", count: 2 });
  });

  it("with enough weigh-ins the real trend counts more and more", () => {
    const weighIns = Array.from({ length: 15 }, (_, i) => ({ date: addDays(today, -2 * (14 - i)), weightKg: 81 - 0.1 * i })); // −0.35 kg/wk
    const p = projectGoalDate({ ...base, recentDays: days(10, 2150), weighIns })!;
    expect(p.basis).toBe("blend");
    expect(p.rateKgPerWeek).toBeLessThan(0.5);
    expect(p.rateKgPerWeek).toBeGreaterThan(0.35);
    expect(p.reasons.some((r) => r.code === "weight_trend")).toBe(true);
  });

  it("not progressing → no date, flagged as not reachable at this pace", () => {
    const p = projectGoalDate({ ...base, recentDays: days(10, 2750) })!;
    expect(p.reachable).toBe(false);
    expect(p.targetDate).toBeNull();
  });

  it("already at (or past) the target → reached today", () => {
    const p = projectGoalDate({ ...base, currentWeightKg: 71.5 })!;
    expect(p).toMatchObject({ reached: true, targetDate: today });
  });

  it("gain goal uses a surplus", () => {
    const p = projectGoalDate({ ...base, goal: "gain", currentWeightKg: 70, targetWeightKg: 74, plannedRateKg: 0.25, calorieTarget: 2950, recentDays: days(7, 2950) })!;
    expect(p.rateKgPerWeek).toBeCloseTo(0.23, 2); // +250/day
  });

  it("maintain has no goal date", () => {
    expect(projectGoalDate({ ...base, goal: "maintain", targetWeightKg: null })).toBeNull();
  });

  it("days changed vs the original plan", () => {
    const p = projectGoalDate({ ...base, recentDays: days(10, 2450) })!;
    expect(p.deltaDays).toBeGreaterThan(100);
  });
});

describe("describeGoalChange", () => {
  it("writes a plain explanation with dates and reasons", () => {
    const p = projectGoalDate({ ...base, originalTargetDate: addDays(today, 112), recentDays: days(10, 2430), missedSessions: 1 })!;
    const text = describeGoalChange(p, addDays(today, 112));
    expect(text).toMatch(/^Goal date: 23 Mar 2027 → /);
    expect(text).toMatch(/\(\+\d+ days\)/);
    expect(text).toMatch(/you averaged 280 kcal above target/);
    expect(text).toMatch(/1 session was missed/);
  });
  it("on pace", () => {
    const p = projectGoalDate({ ...base, originalTargetDate: addDays(today, 112) })!;
    expect(describeGoalChange(p, addDays(today, 112))).toBe("Goal date: 23 Mar 2027. On pace with your plan.");
  });
  it("not reachable", () => {
    const p = projectGoalDate({ ...base, recentDays: days(10, 2800) })!;
    expect(describeGoalChange(p, "2027-03-23")).toMatch(/At this pace you won't reach 72 kg/);
  });
  it("in pounds when that's the user's unit", () => {
    const p = projectGoalDate({ ...base, recentDays: days(10, 2800) })!;
    expect(describeGoalChange(p, "2027-03-23", "lb")).toMatch(/At this pace you won't reach 158.7 lb/);
  });
});
