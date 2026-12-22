import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/nutrition";
import type { ExerciseLookup, StatsSet, StatsWorkout } from "@/lib/workouts/stats";
import { achievements, goalStartedAt, longestRunReached, type AchievementInput } from "./achievements";

const lookup: ExerciseLookup = (slug) =>
  slug === "plank"
    ? { name: "Plank", primaryMuscle: "abs", secondaryMuscles: [], trackingType: "duration" }
    : { name: "Bench", primaryMuscle: "chest", secondaryMuscles: [], trackingType: "weight_reps" };

const TODAY = "2026-12-22"; // a Tuesday

const empty: AchievementInput = {
  today: TODAY,
  timeZone: "UTC",
  workouts: [],
  sets: [],
  lookup,
  foodDates: [],
  water: [],
  waterGoalMl: 2500,
  fasts: [],
  photoDates: [],
  weight: null,
};

/** n workouts, one a day from `start`, each with one bench set of weight × reps. */
function history(n: number, start: string, weightKg = 50, reps = 10, setsEach = 1) {
  const workouts: StatsWorkout[] = [];
  const sets: StatsSet[] = [];
  for (let i = 0; i < n; i++) {
    const date = addDays(start, i);
    const id = `w${i}`;
    workouts.push({ id, date, startedAt: `${date}T10:00:00Z`, durationSeconds: 3600 });
    for (let k = 0; k < setsEach; k++) {
      sets.push({ workoutId: id, exerciseSlug: "bench", setNumber: k + 1, setType: "normal", weightKg, reps, durationSeconds: null, distanceM: null });
    }
  }
  return { workouts, sets };
}

const byId = (input: AchievementInput) => new Map(achievements(input).map((a) => [a.id, a]));

describe("longestRunReached", () => {
  it("returns the date a run of consecutive days first reached the length", () => {
    expect(longestRunReached(["2026-01-01", "2026-01-02", "2026-01-04", "2026-01-05", "2026-01-06"], 3)).toBe("2026-01-06");
    expect(longestRunReached(["2026-01-01", "2026-01-02"], 3)).toBeNull();
    expect(longestRunReached(["2026-01-03", "2026-01-01", "2026-01-02", "2026-01-02"], 3)).toBe("2026-01-03");
  });
});

describe("achievements", () => {
  it("lists every badge locked with progress when there's no history", () => {
    const list = achievements(empty);
    expect(list.every((a) => a.earnedOn === null)).toBe(true);
    expect(list.every((a) => a.progress !== null)).toBe(true);
    const ids = list.map((a) => a.id);
    expect(ids).toEqual(
      expect.arrayContaining(["first-workout", "workouts-10", "workouts-50", "workouts-100", "first-pr", "food-7", "food-30", "training-4w", "volume-100k", "volume-1m", "first-fast", "water-7", "first-photo"]),
    );
    expect(ids).not.toContain("weight-halfway"); // no plan target
  });

  it("dates workout milestones at the workout that crossed them", () => {
    const { workouts, sets } = history(12, "2026-11-01");
    const a = byId({ ...empty, workouts, sets });
    expect(a.get("first-workout")!.earnedOn).toBe("2026-11-01");
    expect(a.get("workouts-10")!.earnedOn).toBe("2026-11-10");
    expect(a.get("workouts-50")!.earnedOn).toBeNull();
    expect(a.get("workouts-50")!.progress).toEqual({ current: 12, target: 50, unit: "count" });
  });

  it("orders workouts by start time, not input order", () => {
    const { workouts, sets } = history(10, "2026-11-01");
    const a = byId({ ...empty, workouts: [...workouts].reverse(), sets });
    expect(a.get("first-workout")!.earnedOn).toBe("2026-11-01");
  });

  it("finds the first personal record from history", () => {
    const { workouts, sets } = history(3, "2026-11-01");
    sets[2] = { ...sets[2], weightKg: 60 }; // third workout beats the first two
    const a = byId({ ...empty, workouts, sets });
    expect(a.get("first-pr")!.earnedOn).toBe("2026-11-03");
    const flat = history(3, "2026-11-01");
    expect(byId({ ...empty, ...flat }).get("first-pr")!.earnedOn).toBeNull();
  });

  it("totals volume from working sets only and dates the crossing", () => {
    // 10 sets × 100 kg × 10 reps = 10,000 kg per workout → 100k on workout 10.
    const { workouts, sets } = history(11, "2026-10-01", 100, 10, 10);
    sets.push({ workoutId: "w0", exerciseSlug: "bench", setNumber: 99, setType: "warmup", weightKg: 1000, reps: 100, durationSeconds: null, distanceM: null });
    sets.push({ workoutId: "w0", exerciseSlug: "plank", setNumber: 1, setType: "normal", weightKg: null, reps: null, durationSeconds: 60, distanceM: null });
    const a = byId({ ...empty, workouts, sets });
    expect(a.get("volume-100k")!.earnedOn).toBe("2026-10-10");
    expect(a.get("volume-1m")!.progress).toEqual({ current: 110_000, target: 1_000_000, unit: "kg" });
  });

  it("food streaks stay earned once reached; locked progress is the current streak", () => {
    const run = Array.from({ length: 8 }, (_, i) => addDays("2026-11-01", i));
    const recent = [addDays(TODAY, -2), addDays(TODAY, -1)];
    const a = byId({ ...empty, foodDates: [...run, ...recent] });
    expect(a.get("food-7")!.earnedOn).toBe("2026-11-07");
    expect(a.get("food-30")!.earnedOn).toBeNull();
    expect(a.get("food-30")!.progress).toEqual({ current: 2, target: 30, unit: "days" });
  });

  it("current food streak counts up to today, or yesterday if today isn't logged yet", () => {
    const a = byId({ ...empty, foodDates: [addDays(TODAY, -1), addDays(TODAY, -2), addDays(TODAY, -3)] });
    expect(a.get("food-7")!.progress!.current).toBe(3);
    const b = byId({ ...empty, foodDates: [addDays(TODAY, -3)] });
    expect(b.get("food-7")!.progress!.current).toBe(0);
  });

  it("a 4-week training streak is dated at the first workout of the fourth week", () => {
    // Mondays 2026-11-02, 09, 16, 23 → week 4 starts 2026-11-23 (workout on Wednesday the 25th).
    const dates = ["2026-11-02", "2026-11-10", "2026-11-18", "2026-11-25", "2026-11-27"];
    const workouts = dates.map((d, i) => ({ id: `w${i}`, date: d, startedAt: `${d}T09:00:00Z`, durationSeconds: 1800 }));
    const a = byId({ ...empty, workouts });
    expect(a.get("training-4w")!.earnedOn).toBe("2026-11-25");
  });

  it("training streak progress uses the current week streak", () => {
    const dates = [addDays(TODAY, -8), addDays(TODAY, -1)]; // last week and this week
    const workouts = dates.map((d, i) => ({ id: `w${i}`, date: d, startedAt: `${d}T09:00:00Z`, durationSeconds: 1800 }));
    expect(byId({ ...empty, workouts }).get("training-4w")!.progress).toEqual({ current: 2, target: 4, unit: "weeks" });
  });

  it("a fast counts only when finished and at least as long as its goal, dated in the user's zone", () => {
    const a = byId({
      ...empty,
      timeZone: "Asia/Kolkata",
      fasts: [
        { startedAt: "2026-12-01T10:00:00Z", endedAt: "2026-12-02T00:00:00Z", goalHours: 16 }, // 14 h: short
        { startedAt: "2026-12-05T04:00:00Z", endedAt: null, goalHours: 16 }, // still going
        { startedAt: "2026-12-10T03:00:00Z", endedAt: "2026-12-10T19:00:00Z", goalHours: 16 }, // 16 h, ends 00:30 IST on the 11th
      ],
    });
    expect(a.get("first-fast")!.earnedOn).toBe("2026-12-11");
  });

  it("water goal counts 7 days in total, not necessarily in a row", () => {
    const water = [
      ...Array.from({ length: 6 }, (_, i) => ({ date: addDays("2026-11-01", i * 2), ml: 2500 })),
      { date: "2026-12-01", ml: 1000 },
      { date: "2026-12-01", ml: 1500 }, // same day, adds to 2500
      { date: "2026-12-02", ml: 2000 },
    ];
    const a = byId({ ...empty, water });
    expect(a.get("water-7")!.earnedOn).toBe("2026-12-01");
    const b = byId({ ...empty, water: water.slice(0, 6) });
    expect(b.get("water-7")!.progress).toEqual({ current: 6, target: 7, unit: "days" });
  });

  it("first progress photo uses the earliest photo date", () => {
    expect(byId({ ...empty, photoDates: ["2026-12-03", "2026-11-20"] }).get("first-photo")!.earnedOn).toBe("2026-11-20");
  });

  describe("weight halfway", () => {
    const plan = { goal: "lose", startKg: 90, targetKg: 80, planStart: "2026-10-01" };

    it("is earned the first time a weigh-in since the plan began is halfway to the target", () => {
      const a = byId({
        ...empty,
        weight: {
          ...plan,
          weighIns: [
            { date: "2026-09-01", weightKg: 84 }, // before the plan: ignored
            { date: "2026-10-15", weightKg: 87 },
            { date: "2026-11-01", weightKg: 85 },
            { date: "2026-11-15", weightKg: 86 },
          ],
        },
      });
      expect(a.get("weight-halfway")!.earnedOn).toBe("2026-11-01");
    });

    it("shows progress toward halfway from the latest weigh-in, for gaining too", () => {
      const a = byId({ ...empty, weight: { goal: "gain", startKg: 60, targetKg: 66, planStart: "2026-10-01", weighIns: [{ date: "2026-11-01", weightKg: 61.5 }] } });
      expect(a.get("weight-halfway")!.earnedOn).toBeNull();
      expect(a.get("weight-halfway")!.progress).toEqual({ current: 1.5, target: 3, unit: "bodyKg" });
    });

    it("never shows negative progress when moving the other way", () => {
      const a = byId({ ...empty, weight: { ...plan, weighIns: [{ date: "2026-11-01", weightKg: 92 }] } });
      expect(a.get("weight-halfway")!.progress!.current).toBe(0);
    });

    it("is left out for maintain goals and when start equals target", () => {
      expect(byId({ ...empty, weight: { ...plan, goal: "maintain", weighIns: [] } }).has("weight-halfway")).toBe(false);
      expect(byId({ ...empty, weight: { ...plan, targetKg: 90, weighIns: [] } }).has("weight-halfway")).toBe(false);
      expect(byId({ ...empty, weight: { ...plan, targetKg: null, weighIns: [] } }).has("weight-halfway")).toBe(false);
    });
  });
});

describe("goalStartedAt", () => {
  const v = (version: number, createdAt: string, startKg: number, targetKg: number | null) => ({ version, createdAt, startKg, targetKg });

  it("walks back through versions that kept the same start and target weight", () => {
    const versions = [v(1, "2026-01-01T00:00:00Z", 95, 85), v(2, "2026-03-01T00:00:00Z", 90, 80), v(3, "2026-04-01T00:00:00Z", 90, 80), v(4, "2026-05-01T00:00:00Z", 90, 80)];
    expect(goalStartedAt(versions)).toBe("2026-03-01T00:00:00Z");
  });

  it("uses the newest version when its goal changed, and null without plans", () => {
    expect(goalStartedAt([v(1, "2026-01-01T00:00:00Z", 90, 80), v(2, "2026-02-01T00:00:00Z", 90, 78)])).toBe("2026-02-01T00:00:00Z");
    expect(goalStartedAt([])).toBeNull();
  });
});
