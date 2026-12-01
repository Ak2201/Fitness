import { describe, expect, it } from "vitest";
import {
  formatHours,
  lastWeeks,
  monthRange,
  monthlyReport,
  muscleSplit,
  recordsPerWorkout,
  shiftMonth,
  topExercises,
  totalsFor,
  weekStart,
  weeklyMuscleSets,
  weeklyTotals,
  type ExerciseLookup,
  type StatsSet,
  type StatsWorkout,
} from "./stats";

const EX: Record<string, ReturnType<ExerciseLookup>> = {
  bench: { name: "Bench", primaryMuscle: "chest", secondaryMuscles: ["triceps", "shoulders"], trackingType: "weight_reps" },
  row: { name: "Row", primaryMuscle: "back", secondaryMuscles: ["biceps"], trackingType: "weight_reps" },
  pushup: { name: "Push-up", primaryMuscle: "chest", secondaryMuscles: ["triceps"], trackingType: "bodyweight_reps" },
  run: { name: "Run", primaryMuscle: "cardio", secondaryMuscles: [], trackingType: "distance_duration" },
  plank: { name: "Plank", primaryMuscle: "abs", secondaryMuscles: [], trackingType: "duration" },
};
const lookup: ExerciseLookup = (slug) => EX[slug] ?? null;

const w = (id: string, date: string, durationSeconds: number | null = 3600): StatsWorkout => ({ id, date, startedAt: `${date}T10:00:00Z`, durationSeconds });
let n = 0;
const set = (workoutId: string, exerciseSlug: string, weightKg: number | null, reps: number | null, extra: Partial<StatsSet> = {}): StatsSet => ({
  workoutId,
  exerciseSlug,
  setNumber: ++n,
  setType: "normal",
  weightKg,
  reps,
  durationSeconds: null,
  distanceM: null,
  ...extra,
});

describe("weeks", () => {
  it("weekStart is the Monday", () => {
    expect(weekStart("2026-12-02")).toBe("2026-11-30"); // Wednesday
    expect(weekStart("2026-11-30")).toBe("2026-11-30");
    expect(weekStart("2026-12-06")).toBe("2026-11-30"); // Sunday
  });
  it("lastWeeks ends with this week", () => {
    expect(lastWeeks("2026-12-02", 3)).toEqual(["2026-11-16", "2026-11-23", "2026-11-30"]);
  });
});

describe("muscleSplit", () => {
  it("primary muscle counts 1, secondary counts half; warm-ups, empty sets and cardio are left out", () => {
    const sets = [
      set("a", "bench", 60, 8),
      set("a", "bench", 60, 8),
      set("a", "bench", 40, 10, { setType: "warmup" }),
      set("a", "bench", 60, 0),
      set("a", "row", 50, 10),
      set("a", "run", null, null, { distanceM: 5000, durationSeconds: 1500 }),
      set("a", "unknown", 10, 10),
    ];
    const split = muscleSplit(sets, lookup);
    expect(split.map((m) => [m.muscle, m.sets])).toEqual([
      ["chest", 2],
      ["back", 1],
      ["shoulders", 1],
      ["triceps", 1],
      ["biceps", 0.5],
    ]);
    expect(split.reduce((t, m) => t + m.share, 0)).toBeCloseTo(1);
    expect(split[0].share).toBeCloseTo(2 / 5.5);
  });

  it("a time-only exercise counts when time was logged", () => {
    expect(muscleSplit([set("a", "plank", null, null, { durationSeconds: 60 }), set("a", "plank", null, null, { durationSeconds: 0 })], lookup)).toEqual([
      { muscle: "abs", sets: 1, share: 1 },
    ]);
  });

  it("empty input → empty split", () => {
    expect(muscleSplit([], lookup)).toEqual([]);
  });
});

describe("weekly series", () => {
  const workouts = [w("a", "2026-11-17"), w("b", "2026-11-19", 1800), w("c", "2026-12-01", null)];
  const sets = [set("a", "bench", 100, 5), set("b", "bench", 100, 5), set("b", "row", 50, 10), set("c", "pushup", null, 20)];
  const weeks = ["2026-11-16", "2026-11-23", "2026-11-30"];

  it("sets per muscle per week", () => {
    const out = weeklyMuscleSets(weeks, workouts, sets, lookup);
    expect(out[0]).toEqual({ week: "2026-11-16", sets: { chest: 2, back: 1, triceps: 1, shoulders: 1, biceps: 0.5 } });
    expect(out[1].sets).toEqual({});
    expect(out[2].sets).toEqual({ chest: 1, triceps: 0.5 });
  });

  it("workouts, duration, volume and sets per week (bodyweight reps add no volume)", () => {
    expect(weeklyTotals(weeks, workouts, sets, lookup)).toEqual([
      { week: "2026-11-16", workouts: 2, durationSeconds: 5400, volumeKg: 1500, sets: 3 },
      { week: "2026-11-23", workouts: 0, durationSeconds: 0, volumeKg: 0, sets: 0 },
      { week: "2026-11-30", workouts: 1, durationSeconds: 0, volumeKg: 0, sets: 1 },
    ]);
  });

  it("totalsFor ignores sets of other workouts", () => {
    expect(totalsFor([workouts[0]], sets, lookup)).toEqual({ workouts: 1, durationSeconds: 3600, volumeKg: 500, sets: 1 });
  });
});

describe("recordsPerWorkout", () => {
  it("first time is never a record; later bests count once per kind per exercise", () => {
    const workouts = [w("b", "2026-11-05"), w("a", "2026-11-01"), w("c", "2026-11-09")];
    const sets = [
      set("a", "bench", 100, 5),
      // heavier and better e1RM and better set volume: 3 kinds (two sets but counted once per kind)
      set("b", "bench", 105, 5),
      set("b", "bench", 107.5, 5),
      // worse: nothing
      set("c", "bench", 90, 5),
    ];
    const r = recordsPerWorkout(workouts, sets, lookup);
    expect(r.get("a")).toBe(0);
    expect(r.get("b")).toBe(3);
    expect(r.get("c")).toBe(0);
  });

  it("warm-ups never set records", () => {
    const r = recordsPerWorkout([w("a", "2026-11-01"), w("b", "2026-11-02")], [set("a", "bench", 100, 5), set("b", "bench", 150, 5, { setType: "warmup" })], lookup);
    expect(r.get("b")).toBe(0);
  });
});

describe("topExercises", () => {
  it("most sets first, then volume", () => {
    const workouts = [w("a", "2026-11-01"), w("b", "2026-11-03")];
    const sets = [set("a", "row", 50, 10), set("a", "bench", 100, 5), set("b", "bench", 100, 5), set("b", "row", 60, 10)];
    expect(topExercises(workouts, sets, lookup)).toEqual([
      { slug: "row", name: "Row", sets: 2, workouts: 2, volumeKg: 1100 },
      { slug: "bench", name: "Bench", sets: 2, workouts: 2, volumeKg: 1000 },
    ]);
    expect(topExercises(workouts, sets, lookup, 1)).toHaveLength(1);
  });
});

describe("months", () => {
  it("monthRange and shiftMonth handle month lengths and year ends", () => {
    expect(monthRange("2026-02")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(monthRange("2028-02").to).toBe("2028-02-29");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });

  it("monthlyReport compares with the previous month and judges records against all history", () => {
    const workouts = [w("o", "2026-09-20"), w("p", "2026-10-10", 1800), w("q", "2026-11-03", 3000), w("r", "2026-11-20", 3000)];
    const sets = [
      set("o", "bench", 100, 5),
      set("p", "bench", 90, 5),
      set("q", "bench", 100, 5),
      set("q", "bench", 100, 5),
      set("r", "bench", 102.5, 5), // weight, e1RM and set volume records
      set("r", "row", 60, 10), // first time: not a record
    ];
    const r = monthlyReport("2026-11", workouts, sets, lookup);
    expect(r.current).toEqual({ workouts: 2, durationSeconds: 6000, volumeKg: 2113, sets: 4, records: 3 });
    expect(r.previous).toEqual({ workouts: 1, durationSeconds: 1800, volumeKg: 450, sets: 1, records: 0 });
    expect(r.change).toEqual({ workouts: 1, durationSeconds: 4200, volumeKg: 1663, sets: 3, records: 3 });
    expect(r.topExercises.map((t) => t.slug)).toEqual(["bench", "row"]);
    expect(r.muscles[0]).toMatchObject({ muscle: "chest", sets: 3 });
    expect(r.workoutDays).toEqual(["2026-11-03", "2026-11-20"]);
  });

  it("an empty month is all zeros", () => {
    const r = monthlyReport("2026-11", [], [], lookup);
    expect(r.current).toEqual({ workouts: 0, durationSeconds: 0, volumeKg: 0, sets: 0, records: 0 });
    expect(r.topExercises).toEqual([]);
    expect(r.muscles).toEqual([]);
  });
});

describe("formatHours", () => {
  it("minutes, then hours and minutes", () => {
    expect(formatHours(0)).toBe("0 min");
    expect(formatHours(2700)).toBe("45 min");
    expect(formatHours(11100)).toBe("3 h 5 min");
  });
});
