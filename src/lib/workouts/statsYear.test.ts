import { describe, expect, it } from "vitest";
import {
  heatLevel,
  longestWeekStreak,
  rangeLabel,
  rangeStart,
  shareLevel,
  topExercises,
  weekStartOn,
  yearCalendar,
  yearInReview,
  yearRange,
  type ExerciseLookup,
  type StatsSet,
  type StatsWorkout,
} from "./stats";

const EX: Record<string, ReturnType<ExerciseLookup>> = {
  bench: { name: "Bench", primaryMuscle: "chest", secondaryMuscles: ["triceps"], trackingType: "weight_reps" },
  row: { name: "Row", primaryMuscle: "back", secondaryMuscles: ["biceps"], trackingType: "weight_reps" },
  pushup: { name: "Push-up", primaryMuscle: "chest", secondaryMuscles: [], trackingType: "bodyweight_reps" },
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

describe("ranges", () => {
  it("rangeStart gives the first day of the range, or nothing for all time", () => {
    expect(rangeStart("7", "2026-12-22")).toBe("2026-12-16");
    expect(rangeStart("30", "2026-12-22")).toBe("2026-11-23");
    expect(rangeStart("90", "2026-12-22")).toBe("2026-09-24");
    expect(rangeStart("365", "2026-12-22")).toBe("2025-12-23");
    expect(rangeStart("all", "2026-12-22")).toBeUndefined();
  });
  it("rangeLabel words each range", () => {
    expect(rangeLabel("7")).toBe("last 7 days");
    expect(rangeLabel("365")).toBe("last 12 months");
    expect(rangeLabel("all")).toBe("all time");
  });
});

describe("topExercises by volume", () => {
  it("sorts by volume when asked and leaves out exercises with no volume", () => {
    const workouts = [w("a", "2026-12-01")];
    const sets = [
      set("a", "bench", 100, 5),
      set("a", "row", 50, 10),
      set("a", "row", 50, 10),
      set("a", "row", 50, 10),
      set("a", "pushup", null, 20),
      set("a", "pushup", null, 20),
      set("a", "pushup", null, 20),
      set("a", "pushup", null, 20),
    ];
    expect(topExercises(workouts, sets, lookup).map((t) => t.slug)).toEqual(["pushup", "row", "bench"]);
    expect(topExercises(workouts, sets, lookup, 5, "volume").map((t) => [t.slug, t.volumeKg])).toEqual([
      ["row", 1500],
      ["bench", 500],
    ]);
  });
});

describe("shareLevel", () => {
  it("bins a share against the biggest one into 1–4; none is 0", () => {
    expect(shareLevel(0, 0.4)).toBe(0);
    expect(shareLevel(0.4, 0.4)).toBe(4);
    expect(shareLevel(0.3, 0.4)).toBe(3);
    expect(shareLevel(0.2, 0.4)).toBe(2);
    expect(shareLevel(0.01, 0.4)).toBe(1);
    expect(shareLevel(0.1, 0)).toBe(0);
  });
});

describe("weeks with a first day", () => {
  it("weekStartOn uses Monday or Sunday", () => {
    expect(weekStartOn("2026-12-22", "mon")).toBe("2026-12-21"); // Tuesday
    expect(weekStartOn("2026-12-22", "sun")).toBe("2026-12-20");
    expect(weekStartOn("2026-12-20", "sun")).toBe("2026-12-20");
    expect(weekStartOn("2026-12-20", "mon")).toBe("2026-12-14");
  });
  it("longestWeekStreak counts the longest run of weeks with a workout", () => {
    expect(longestWeekStreak([], "mon")).toBe(0);
    // Weeks of 30 Nov, 7 Dec, 14 Dec, then a gap, then 4 Jan.
    expect(longestWeekStreak(["2026-12-01", "2026-12-08", "2026-12-08", "2026-12-14", "2027-01-05"], "mon")).toBe(3);
    // Sunday 6 Dec and Monday 7 Dec: two weeks when weeks start on Monday, one when they start on Sunday.
    expect(longestWeekStreak(["2026-12-06", "2026-12-07"], "mon")).toBe(2);
    expect(longestWeekStreak(["2026-12-06", "2026-12-07"], "sun")).toBe(1);
  });
});

describe("heatLevel", () => {
  it("0 for none, 1, 2, then 3 for three or more workouts a day", () => {
    expect([0, 1, 2, 3, 5].map(heatLevel)).toEqual([0, 1, 2, 3, 3]);
  });
});

describe("yearCalendar", () => {
  it("twelve months of weeks with workout counts, using the first day of the week", () => {
    const cal = yearCalendar("2026", ["2026-12-01", "2026-12-01", "2026-03-15", "2025-12-31"], "sun");
    expect(cal).toHaveLength(12);
    expect(cal[0].month).toBe("2026-01");
    expect(cal[11].workouts).toBe(2);
    expect(cal[2].workouts).toBe(1);
    expect(cal[0].workouts).toBe(0);
    // 1 Dec 2026 is a Tuesday: two empty cells before it when weeks start on Sunday.
    expect(cal[11].weeks[0].slice(0, 3)).toEqual([null, null, { date: "2026-12-01", count: 2 }]);
    expect(cal[11].weeks.flat().filter(Boolean)).toHaveLength(31);
    const mon = yearCalendar("2026", [], "mon");
    expect(mon[11].weeks[0][0]).toBeNull();
    expect(mon[11].weeks[0][1]).toEqual({ date: "2026-12-01", count: 0 });
  });
});

describe("yearInReview", () => {
  it("adds up the year, picks the favourite exercise and best month, and counts records against all history", () => {
    expect(yearRange("2026")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    const workouts = [w("old", "2025-12-30"), w("a", "2026-01-05", 3000), w("b", "2026-01-12", 3000), w("c", "2026-03-02", 1800), w("d", "2026-03-04", 1800)];
    const sets = [
      set("old", "bench", 100, 5),
      set("a", "bench", 90, 5), // not a record (old had 100)
      set("a", "bench", 40, 10, { setType: "warmup" }),
      set("b", "bench", 105, 5), // record
      set("b", "row", 60, 10),
      set("c", "row", 60, 10),
      set("c", "row", 60, 10),
      set("d", "plank", null, null, { durationSeconds: 60 }),
    ];
    const r = yearInReview("2026", workouts, sets, lookup, "mon");
    expect(r.totals.workouts).toBe(4);
    expect(r.totals.durationSeconds).toBe(9600);
    expect(r.totals.sets).toBe(6);
    expect(r.totals.volumeKg).toBe(90 * 5 + 105 * 5 + 3 * 600);
    // January: 2 workouts; March: 2 workouts but less volume → January is best.
    expect(r.bestMonth?.month).toBe("2026-01");
    expect(r.months).toHaveLength(12);
    expect(r.months[2]).toMatchObject({ month: "2026-03", workouts: 2, sets: 3 });
    expect(r.favourite?.slug).toBe("row"); // 3 sets vs bench 2
    expect(r.longestStreakWeeks).toBe(2); // weeks of 5 and 12 Jan
    expect(r.muscles[0].muscle).toBe("back");
    expect(r.records).toBe(3); // bench in "b": heavier weight, estimated 1RM and set volume than everything before (incl. 2025)
    // The 2025 workout's records don't count for 2026.
    const old = yearInReview("2025", workouts, sets, lookup, "mon");
    expect(old.totals.workouts).toBe(1);
    expect(old.records).toBe(0); // the first workout ever sets no records (nothing earlier to beat)
  });
  it("an empty year has no favourite or best month", () => {
    const r = yearInReview("2024", [], [], lookup, "mon");
    expect(r.totals.workouts).toBe(0);
    expect(r.favourite).toBeNull();
    expect(r.bestMonth).toBeNull();
    expect(r.longestStreakWeeks).toBe(0);
  });
  it("best month tie: same workouts and volume → the earlier month", () => {
    const r = yearInReview("2026", [w("x", "2026-02-02"), w("y", "2026-05-04")], [], lookup, "mon");
    expect(r.bestMonth?.month).toBe("2026-02");
  });
});
