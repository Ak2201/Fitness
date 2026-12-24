import { describe, expect, it } from "vitest";
import type { Tables } from "@/types/database";
import { planWithSchedule, scheduleForPlan, scheduleFromRow } from "./schedule";

const plan = {
  id: "p1",
  user_id: "u",
  version: 3,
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
  training_day_calories: 2300,
  rest_day_calories: 2090,
  training_day_carb_g: 294,
  rest_day_carb_g: 241,
  created_at: "2026-12-01T00:00:00Z",
} as unknown as Tables<"plans">;

describe("scheduleFromRow", () => {
  it("reads and normalizes a row", () => {
    expect(scheduleFromRow({ gym_days: [5, 1, 3], cardio_days: { badminton: [7, 6], walking: [] } })).toEqual({
      gymDays: [1, 3, 5],
      cardioDays: { badminton: [6, 7] },
    });
  });
  it("bad data → null or empty cardio", () => {
    expect(scheduleFromRow(null)).toBeNull();
    expect(scheduleFromRow({ gym_days: [9] })).toBeNull();
    expect(scheduleFromRow({ gym_days: [1], cardio_days: { skydiving: [1] } })).toEqual({ gymDays: [1], cardioDays: {} });
  });
});

describe("scheduleForPlan", () => {
  it("only uses a schedule that matches the plan's training days", () => {
    const s = { gymDays: [1, 2, 4, 5], cardioDays: {} };
    expect(scheduleForPlan(s, 4)).toBe(s);
    expect(scheduleForPlan(s, 3)).toBeNull();
    expect(scheduleForPlan(null, 3)).toBeNull();
  });
});

describe("planWithSchedule", () => {
  it("bumps the version, changes days and cardio, keeps calories and recomputes the day split", () => {
    const next = planWithSchedule(plan, { trainingDays: 3, cardioTypes: ["badminton"] }, "male");
    expect(next).toMatchObject({ version: 4, training_days: 3, cardio_types: ["badminton"], calorie_target: 2209, protein_g: 144 });
    expect(next.training_day_calories).toBeGreaterThan(next.rest_day_calories!);
    // weekly total is preserved: 3 training + 4 rest days ≈ 7 × target
    expect(Math.abs(3 * next.training_day_calories! + 4 * next.rest_day_calories! - 7 * 2209)).toBeLessThan(10);
  });

  it("keeps the training focus (Phase 19), so a schedule change or rebuild doesn't reset it to Muscle", () => {
    expect(planWithSchedule({ ...plan, training_focus: "strength" }, { trainingDays: 3, cardioTypes: [] }, "male").training_focus).toBe("strength");
  });
});
