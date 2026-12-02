import { describe, expect, it } from "vitest";
import { activityBurned, averageBalance, dayBalance, lastNDays, plannedBalance } from "./balance";

const plan = { bmr: 1780, tdee: 2759, calorieTarget: 2209, weightKg: 80 };
const base = { date: "2026-11-30", intakeKcal: 2100, appleActiveKcal: null, manualKcal: 0, importedWorkoutKcal: 0, strengthMinutes: 0 };

describe("dayBalance", () => {
  it("with Apple data: BMR + active energy + manual activities", () => {
    const d = dayBalance({ ...base, appleActiveKcal: 650, manualKcal: 100, importedWorkoutKcal: 455, strengthMinutes: 60 }, plan);
    // imported workouts and gym sessions are already inside Apple's active energy
    expect(d).toEqual({ date: "2026-11-30", intake: 2100, bmr: 1780, activity: 750, burned: 2530, balance: -430, basis: "apple" });
  });

  it("without Apple data: plan's everyday movement + manual + imported + gym estimate", () => {
    const d = dayBalance({ ...base, manualKcal: 480, strengthMinutes: 60 }, plan);
    // everyday 979 + manual 480 + gym (3.5 − 1) × 80 × 1 = 200
    expect(d).toMatchObject({ activity: 1659, burned: 3439, balance: -1339, basis: "estimate" });
  });

  it("a rest day with no extra activity equals TDEE", () => {
    expect(dayBalance(base, plan)).toMatchObject({ burned: 2759, balance: -659 });
  });

  it("no food logged means no balance (not a fake 3,000 kcal deficit)", () => {
    expect(dayBalance({ ...base, intakeKcal: null }, plan)).toMatchObject({ intake: null, balance: null, burned: 2759 });
  });
});

describe("helpers", () => {
  it("planned balance is target − TDEE", () => expect(plannedBalance(plan)).toBe(-550));
  it("lists days oldest first", () => expect(lastNDays("2026-12-01", 3)).toEqual(["2026-11-29", "2026-11-30", "2026-12-01"]));
  it("averages only logged days", () => {
    const days = [dayBalance(base, plan), dayBalance({ ...base, intakeKcal: null }, plan), dayBalance({ ...base, intakeKcal: 2759 }, plan)];
    expect(averageBalance(days)).toBe(-329); // (−659 + 0) / 2 = −329.5, rounded
    expect(averageBalance([dayBalance({ ...base, intakeKcal: null }, plan)])).toBeNull();
  });
});

describe("activityBurned", () => {
  const day = { date: "2026-12-02", intakeKcal: 1800, appleActiveKcal: null, manualKcal: 0, importedWorkoutKcal: 0, strengthMinutes: 0 };
  it("uses Apple active energy (plus manual entries) and never adds Watch workouts again", () => {
    expect(activityBurned({ ...day, appleActiveKcal: 540, manualKcal: 60, importedWorkoutKcal: 300 }, 80)).toBe(600);
  });
  it("without Apple data: logged and imported activities plus gym time", () => {
    expect(activityBurned({ ...day, manualKcal: 200, importedWorkoutKcal: 100 }, 80)).toBe(300);
    expect(activityBurned({ ...day, strengthMinutes: 60 }, 80)).toBeGreaterThan(0);
    expect(activityBurned({ ...day, strengthMinutes: 60 }, null)).toBe(0);
  });
});
