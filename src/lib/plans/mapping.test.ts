import { describe, expect, it } from "vitest";
import { buildPlan } from "@/lib/nutrition";
import type { OnboardingValues } from "@/lib/validation/onboarding";
import { resolveToday, toBodyMetricUpsert, toPlanInput, toPlanInsert, toProfileUpdate } from "./mapping";

const values: OnboardingValues = {
  displayName: "  Arun ",
  dateOfBirth: "1996-06-15",
  sex: "male",
  heightCm: 180,
  activityLevel: "moderate",
  weightKg: 80,
  bodyFatPct: 22,
  goal: "lose",
  targetType: "weight",
  targetWeightKg: 72,
  targetBodyFatPct: 15, // ignored because targetType is weight
  timelineWeeks: 16,
  trainingDays: 4,
  gymDays: [1, 2, 4, 5],
  minutesPerSession: 60,
  experienceLevel: "intermediate",
  trainingFocus: "strength",
  cardioTypes: ["walking", "badminton"],
};

describe("toPlanInput", () => {
  it("passes only the target matching targetType", () => {
    expect(toPlanInput(values)).toMatchObject({ targetWeightKg: 72, targetBodyFatPct: undefined });
    expect(toPlanInput({ ...values, targetType: "bodyFat" })).toMatchObject({
      targetWeightKg: undefined,
      targetBodyFatPct: 15,
    });
  });

  it("drops targets and timeline for maintain", () => {
    expect(toPlanInput({ ...values, goal: "maintain" })).toMatchObject({
      targetWeightKg: undefined,
      targetBodyFatPct: undefined,
      timelineWeeks: undefined,
    });
  });
});

describe("row mapping", () => {
  const numbers = buildPlan(toPlanInput(values), "2026-12-01");

  it("maps a plan insert with server-computed numbers", () => {
    expect(toPlanInsert(values, numbers, "user-1", 3)).toEqual({
      user_id: "user-1",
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
      cardio_types: ["walking", "badminton"],
      training_focus: "strength",
    });
  });

  it("maps profile fields and trims the name", () => {
    expect(toProfileUpdate(values)).toEqual({
      display_name: "Arun",
      date_of_birth: "1996-06-15",
      sex: "male",
      height_cm: 180,
      activity_level: "moderate",
      experience_level: "intermediate",
    });
    expect(toProfileUpdate({ ...values, displayName: "   " }).display_name).toBeNull();
  });

  it("maps today's weigh-in", () => {
    expect(toBodyMetricUpsert(values, "user-1", "2026-12-01")).toEqual({
      user_id: "user-1",
      measured_on: "2026-12-01",
      weight_kg: 80,
      body_fat_pct: 22,
    });
  });
});

describe("resolveToday", () => {
  const now = new Date("2026-12-01T10:00:00Z");
  it("accepts the client's local date within a day of server UTC", () => {
    expect(resolveToday("2026-12-01", now)).toBe("2026-12-01");
    expect(resolveToday("2026-12-02", now)).toBe("2026-12-02"); // e.g. UTC+14
    expect(resolveToday("2026-11-30", now)).toBe("2026-11-30"); // e.g. UTC-12
  });
  it("falls back to server UTC date for anything else", () => {
    expect(resolveToday("2026-12-05", now)).toBe("2026-12-01");
    expect(resolveToday("garbage", now)).toBe("2026-12-01");
    expect(resolveToday(undefined, now)).toBe("2026-12-01");
  });
});
