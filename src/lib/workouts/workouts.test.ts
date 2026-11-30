import { describe, expect, it } from "vitest";
import { defaultProgression } from "@/lib/training/progression";
import { bestE1RM, estimate1RM } from "./e1rm";
import { formatSets, prescriptionForWeek, suggestWeight } from "./suggest";
import { summarizeWorkout } from "./summary";
import { programWeekNumber } from "./week";

describe("estimate1RM (Epley)", () => {
  it.each([
    [100, 1, 100],
    [100, 5, 116.7],
    [60, 10, 80],
    [80, 12, 112],
  ])("%i kg × %i -> %s", (w, r, e) => expect(estimate1RM(w, r)).toBe(e));

  it.each([
    [100, 13],
    [100, 0],
    [0, 5],
    [-10, 5],
    [Number.NaN, 5],
  ])("ignores %s kg × %s", (w, r) => expect(estimate1RM(w, r)).toBeNull());

  it("best of working sets only", () => {
    expect(
      bestE1RM([
        { weightKg: 140, reps: 3, isWarmup: true },
        { weightKg: 100, reps: 5, isWarmup: false },
        { weightKg: 90, reps: 8, isWarmup: false },
        { weightKg: 50, reps: 20, isWarmup: false },
      ]),
    ).toBe(116.7);
    expect(bestE1RM([])).toBeNull();
  });
});

describe("suggestWeight", () => {
  it("adds the increment when every set hit the top of the range", () => {
    expect(suggestWeight([{ weightKg: 60, reps: 10 }, { weightKg: 60, reps: 10 }], 10, 2.5)).toEqual({ weightKg: 62.5, reason: "increase" });
  });
  it("repeats the weight otherwise", () => {
    expect(suggestWeight([{ weightKg: 60, reps: 10 }, { weightKg: 60, reps: 8 }], 10, 2.5)).toEqual({ weightKg: 60, reason: "repeat" });
  });
  it("has no suggestion the first time", () => {
    expect(suggestWeight([], 10, 2.5)).toEqual({ weightKg: null, reason: "first_time" });
  });
  it("formats last time", () => {
    expect(formatSets([{ weightKg: 60, reps: 10 }, { weightKg: 57.5, reps: 9 }])).toBe("60×10, 57.5×9");
  });
});

describe("prescriptionForWeek", () => {
  const rule = defaultProgression("intermediate");
  it("normal weeks keep the plan", () => expect(prescriptionForWeek(4, 100, false, rule)).toEqual({ sets: 4, weightKg: 100 }));
  it("deload weeks halve sets and lighten the weight", () => expect(prescriptionForWeek(4, 100, true, rule)).toEqual({ sets: 2, weightKg: 90 }));
  it("deload with no history keeps the weight empty", () => expect(prescriptionForWeek(3, null, true, rule)).toEqual({ sets: 2, weightKg: null }));
});

describe("programWeekNumber", () => {
  it.each([
    ["2026-12-01", "2026-12-01", 1],
    ["2026-12-01", "2026-12-07", 1],
    ["2026-12-01", "2026-12-08", 2],
    ["2026-12-01", "2027-01-26", 9],
    ["2026-12-05", "2026-12-01", 1],
  ])("start %s, today %s -> week %i", (start, today, week) => expect(programWeekNumber(start, today)).toBe(week));
});

describe("summarizeWorkout", () => {
  const sets = [
    { exerciseSlug: "barbell-bench-press", weightKg: 40, reps: 10, isWarmup: true },
    { exerciseSlug: "barbell-bench-press", weightKg: 80, reps: 8, isWarmup: false },
    { exerciseSlug: "barbell-bench-press", weightKg: 80, reps: 7, isWarmup: false },
    { exerciseSlug: "barbell-row", weightKg: 70, reps: 8, isWarmup: false },
    { exerciseSlug: "barbell-row", weightKg: 70, reps: 0, isWarmup: false },
  ];

  it("counts working sets and volume, skipping warm-ups and 0-rep sets", () => {
    const s = summarizeWorkout(sets, new Map());
    expect(s.workingSets).toBe(3);
    expect(s.volumeKg).toBe(80 * 8 + 80 * 7 + 70 * 8);
    expect(s.exercises).toBe(2);
  });

  it("flags records only when beating earlier workouts", () => {
    const s = summarizeWorkout(sets, new Map([["barbell-bench-press", 101], ["barbell-row", 100]]));
    expect(s.records).toEqual([{ exerciseSlug: "barbell-bench-press", e1rm: 101.3, previous: 101 }]);
  });

  it("first time doing an exercise counts as a record", () => {
    expect(summarizeWorkout(sets, new Map()).records.map((r) => r.exerciseSlug)).toEqual(["barbell-bench-press", "barbell-row"]);
  });
});
