import { describe, expect, it } from "vitest";
import type { Tables } from "@/types/database";
import { adjustedPlan } from "./apply";
import { checkIsDue, decideAdjustment, type AdjustmentInput } from "./decide";

/** Daily weigh-ins for 28 days ending today, changing at `kgPerWeek`. */
function series(kgPerWeek: number, start = 80, days = 28, today = "2026-12-01") {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(Date.parse(today) - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return { date: d, weightKg: Math.round((start + (kgPerWeek / 7) * i) * 100) / 100 };
  });
}

const base: AdjustmentInput = {
  goal: "lose",
  weeklyRateKg: 0.5,
  calorieTarget: 2209,
  sex: "male",
  planStart: "2026-11-01",
  today: "2026-12-01",
  weighIns: series(-0.5),
  avgIntakeKcal: 2200,
};

describe("decideAdjustment: losing", () => {
  it("on track → no change", () => {
    expect(decideAdjustment(base)).toMatchObject({ deltaKcal: 0, reason: "on_track", observedKgPerWeek: -0.5, plannedKgPerWeek: -0.5 });
  });
  it("slightly slow → −100", () => {
    expect(decideAdjustment({ ...base, weighIns: series(-0.3) })).toMatchObject({ deltaKcal: -100, reason: "losing_too_slowly", newTarget: 2109 });
  });
  it("well behind (stalled) → −150", () => {
    expect(decideAdjustment({ ...base, weighIns: series(0) })).toMatchObject({ deltaKcal: -150, newTarget: 2059 });
  });
  it("too fast → +100, much too fast → +150", () => {
    expect(decideAdjustment({ ...base, weighIns: series(-0.8) })).toMatchObject({ deltaKcal: 100, reason: "losing_too_fast" });
    expect(decideAdjustment({ ...base, weighIns: series(-1.0) })).toMatchObject({ deltaKcal: 150 });
  });
  it("faster than 1% of body weight a week counts as too fast even if near plan", () => {
    expect(decideAdjustment({ ...base, weeklyRateKg: 0.7, weighIns: series(-0.85, 70) })).toMatchObject({ reason: "losing_too_fast" });
  });
});

describe("decideAdjustment: gain and maintain", () => {
  it("gaining too slowly → +, too fast → −", () => {
    expect(decideAdjustment({ ...base, goal: "gain", weeklyRateKg: 0.25, weighIns: series(0.05) })).toMatchObject({ deltaKcal: 100, reason: "gaining_too_slowly" });
    expect(decideAdjustment({ ...base, goal: "gain", weeklyRateKg: 0.25, weighIns: series(0.65), avgIntakeKcal: 2300 })).toMatchObject({ deltaKcal: -150, reason: "gaining_too_fast" });
  });
  it("maintain nudges back when drifting", () => {
    expect(decideAdjustment({ ...base, goal: "maintain", weeklyRateKg: 0, weighIns: series(-0.3) })).toMatchObject({ deltaKcal: 100, reason: "drifting_down" });
    expect(decideAdjustment({ ...base, goal: "maintain", weeklyRateKg: 0, weighIns: series(0.1) })).toMatchObject({ deltaKcal: 0, reason: "on_track" });
  });
});

describe("decideAdjustment: holds", () => {
  it("needs 14 days on the plan and 8 recent weigh-ins", () => {
    expect(decideAdjustment({ ...base, planStart: "2026-11-25" })).toMatchObject({ deltaKcal: 0, reason: "not_enough_data", observedKgPerWeek: null });
    expect(decideAdjustment({ ...base, weighIns: series(0).filter((_, i) => i % 4 === 0) })).toMatchObject({ reason: "not_enough_data" });
  });
  it("ignores weigh-ins from before the plan started", () => {
    const old = series(1.5, 76, 28, "2026-10-31");
    expect(decideAdjustment({ ...base, weighIns: [...old, ...series(-0.5)] }).observedKgPerWeek).toBe(-0.5);
  });
  it("eating well above target → hold (it's adherence, not the target)", () => {
    expect(decideAdjustment({ ...base, weighIns: series(0), avgIntakeKcal: 2500 })).toMatchObject({ deltaKcal: 0, reason: "intake_above_target" });
  });
  it("gaining but eating well under target → hold", () => {
    expect(decideAdjustment({ ...base, goal: "gain", weeklyRateKg: 0.25, weighIns: series(0), avgIntakeKcal: 1900 })).toMatchObject({ reason: "intake_below_target" });
  });
  it("never cuts below the safe minimum", () => {
    expect(decideAdjustment({ ...base, calorieTarget: 1550, weighIns: series(0), avgIntakeKcal: 1550 })).toMatchObject({ deltaKcal: 0, reason: "at_safe_minimum" });
    expect(decideAdjustment({ ...base, calorieTarget: 1620, weighIns: series(0), avgIntakeKcal: 1600 })).toMatchObject({ deltaKcal: -100, newTarget: 1520 });
  });
});

describe("checkIsDue", () => {
  it("weekly", () => {
    expect(checkIsDue(null, "2026-12-01")).toBe(true);
    expect(checkIsDue("2026-11-24", "2026-12-01")).toBe(true);
    expect(checkIsDue("2026-11-25", "2026-12-01")).toBe(false);
  });
});

describe("adjustedPlan", () => {
  const plan = {
    id: "p1",
    user_id: "u1",
    version: 2,
    goal: "lose",
    start_weight_kg: 80,
    target_weight_kg: 72,
    target_body_fat_pct: null,
    weekly_rate_kg: 0.5,
    target_date: "2027-03-23",
    bmr: 1780,
    tdee: 2759,
    calorie_target: 2209,
    protein_g: 144,
    fat_g: 61,
    carb_g: 271,
    safety_flags: [],
    training_days: 4,
    minutes_per_session: 60,
    cardio_types: ["walking"],
    created_at: "2026-11-01T00:00:00Z",
    training_day_calories: 2397,
    rest_day_calories: 1957,
    training_day_carb_g: 318,
    rest_day_carb_g: 208,
  } as unknown as Tables<"plans">;

  it("bumps the version, changes carbs only, and recomputes day types", () => {
    const next = adjustedPlan(plan, -150, "male", 30, 79);
    expect(next).toMatchObject({ version: 3, calorie_target: 2059, protein_g: 144, fat_g: 61, carb_g: 234, target_weight_kg: 72 });
    expect(next.training_day_calories! + 0).toBeGreaterThan(next.rest_day_calories!);
    expect(next.safety_flags).toEqual([]);
  });

  it("keeps the training focus (Phase 19)", () => {
    expect(adjustedPlan({ ...plan, training_focus: "general" } as Tables<"plans">, -150, "male", 30, 79).training_focus).toBe("general");
  });

  it("flags a target below the safe minimum and moves fat only if carbs run out", () => {
    const low = adjustedPlan({ ...plan, calorie_target: 1550, carb_g: 20 } as Tables<"plans">, -100, "male", 30, 79);
    expect(low.safety_flags).toContain("BELOW_SAFE_MINIMUM");
    expect(low.carb_g).toBe(0);
    expect(low.fat_g).toBeLessThan(61);
  });
});
