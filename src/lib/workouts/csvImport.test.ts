import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { importBatchSchema } from "@/lib/validation/workoutImport";
import {
  buildImportPayload,
  buildImportRows,
  chunkWorkouts,
  cleanRpe,
  countFittingSets,
  cleanSetValues,
  detectDateOrder,
  detectLayout,
  existingKey,
  instantOf,
  parseCsv,
  parseDateTime,
  parseDuration,
  parseNumber,
  parseSetType,
  parseWorkoutCsv,
  sniffDelimiter,
  summariseImportBatches,
  type ImportWorkoutInput,
  type ParseResult,
} from "./csvImport";
import type { TrackingType } from "./tracking";

const fixture = (name: string) => readFileSync(join(__dirname, "__fixtures__", name), "utf8");
const parseOk = (text: string, opts = {}) => {
  const r = parseWorkoutCsv(text, opts);
  if (!r.ok) throw new Error(r.error);
  return r as ParseResult;
};

describe("parseCsv", () => {
  it("handles quotes, doubled quotes, separators and line breaks inside quotes, CRLF and a BOM", () => {
    const text = '﻿a,b,c\r\n"x, y","he said ""hi""","line\nbreak"\r\n\r\n1,,3';
    expect(parseCsv(text)).toEqual([
      ["a", "b", "c"],
      ["x, y", 'he said "hi"', "line\nbreak"],
      ["1", "", "3"],
    ]);
  });

  it("sniffs the separator from the header line", () => {
    expect(sniffDelimiter("a;b;c\n1,5;2;3")).toBe(";");
    expect(sniffDelimiter('"a;b",c,d')).toBe(",");
    expect(sniffDelimiter("a\tb\tc")).toBe("\t");
    expect(sniffDelimiter("single")).toBe(",");
  });
});

describe("detectLayout", () => {
  it("reads units from headers and picks the layout", () => {
    const a = detectLayout(["title", "start_time", "exercise_title", "set_index", "weight_lbs", "reps", "distance_miles"]);
    expect(a).toMatchObject({ layout: "workout-sets", weightUnit: "lb", distanceUnit: "mi" });
    const b = detectLayout(["Date", "Exercise", "Weight (kg)", "Reps"]);
    expect(b).toMatchObject({ layout: "exercise-log", weightUnit: "kg", distanceUnit: null });
    const c = detectLayout(["Date", "Workout Name", "Exercise Name", "Weight", "Reps"]);
    expect(c?.layout).toBe("workout-sets");
    expect(c?.columns.start).toBe(0);
  });

  it("prefers the most specific header when two columns could be the same field", () => {
    const d = detectLayout(["Workout #", "Date", "Workout", "Workout Name", "Exercise", "Exercise Name", "Reps"]);
    expect(d?.columns).toMatchObject({ workout: 3, exercise: 5 });
    // In a date-only log a "Duration" column is each set's time.
    expect(detectLayout(["Date", "Exercise", "Duration"])?.columns).toMatchObject({ seconds: 2 });
    expect(detectLayout(["Date", "Exercise", "Duration"])?.columns.workoutDuration).toBeUndefined();
  });

  it("refuses files without an exercise or any value column", () => {
    expect(detectLayout(["Date", "Food", "Calories"])).toBeNull();
    expect(detectLayout(["Date", "Exercise", "Category"])).toBeNull();
    expect(detectLayout(["Exercise", "Reps"])).toBeNull();
  });
});

describe("cell parsing", () => {
  it("parses numbers with decimal commas and thousands", () => {
    expect(parseNumber("62.5")).toBe(62.5);
    expect(parseNumber("62,5")).toBe(62.5);
    expect(parseNumber("112,5", true)).toBe(112.5);
    expect(parseNumber("1,000")).toBe(1000);
    expect(parseNumber("")).toBeNull();
    expect(parseNumber("abc")).toBeNull();
    expect(parseNumber("-20")).toBe(-20);
  });

  it("parses durations in the usual shapes", () => {
    expect(parseDuration("1h 5m")).toBe(3900);
    expect(parseDuration("45m")).toBe(2700);
    expect(parseDuration("1:05:00")).toBe(3900);
    expect(parseDuration("0:20:00")).toBe(1200);
    expect(parseDuration("45:30")).toBe(2730);
    expect(parseDuration("90")).toBe(90);
    expect(parseDuration("90s")).toBe(90);
    expect(parseDuration("2 hours")).toBe(7200);
    expect(parseDuration("soon")).toBeNull();
    expect(parseDuration("")).toBeNull();
  });

  it("parses dates and times", () => {
    expect(parseDateTime("2024-01-15 18:30:00")).toEqual({ date: "2024-01-15", time: "18:30", offsetMinutes: null });
    expect(parseDateTime("2024-01-15T13:00:00Z")).toEqual({ date: "2024-01-15", time: "13:00", offsetMinutes: 0 });
    expect(parseDateTime("2024-01-15T18:30:00+05:30")).toEqual({ date: "2024-01-15", time: "18:30", offsetMinutes: 330 });
    expect(parseDateTime("15 Jan 2024, 18:30")).toEqual({ date: "2024-01-15", time: "18:30", offsetMinutes: null });
    expect(parseDateTime("Jan 15, 2024 6:30 PM")).toEqual({ date: "2024-01-15", time: "18:30", offsetMinutes: null });
    expect(parseDateTime("12 December 2024 12:05 am")).toEqual({ date: "2024-12-12", time: "00:05", offsetMinutes: null });
    expect(parseDateTime("2024-03-04")).toEqual({ date: "2024-03-04", time: null, offsetMinutes: null });
    expect(parseDateTime("03/04/2024", "dmy")?.date).toBe("2024-04-03");
    expect(parseDateTime("03/04/2024", "mdy")?.date).toBe("2024-03-04");
    expect(parseDateTime("2024-02-30")).toBeNull();
    expect(parseDateTime("yesterday")).toBeNull();
    expect(parseDateTime("2024-01-15 25:00")).toBeNull();
  });

  it("detects day-first or month-first slash dates, or leaves it open", () => {
    expect(detectDateOrder(["13/01/2024", "01/02/2024"])).toBe("dmy");
    expect(detectDateOrder(["01/13/2024"])).toBe("mdy");
    expect(detectDateOrder(["03/04/2024"])).toBeNull();
    expect(detectDateOrder(["2024-01-13"])).toBeNull();
  });

  it("reads set types from words and set-order markers", () => {
    expect(parseSetType("W")).toBe("warmup");
    expect(parseSetType("warm-up")).toBe("warmup");
    expect(parseSetType("dropset")).toBe("drop");
    expect(parseSetType("F")).toBe("failure");
    expect(parseSetType("")).toBe("normal");
    expect(parseSetType("Rest Timer")).toBeNull();
  });

  it("keeps RPE only on the 5–10 half-step scale", () => {
    expect(cleanRpe(8.5)).toBe(8.5);
    expect(cleanRpe(8.3)).toBe(8.5);
    expect(cleanRpe(4)).toBeNull();
    expect(cleanRpe(11)).toBeNull();
    expect(cleanRpe(null)).toBeNull();
  });
});

describe("parseWorkoutCsv: one row per set, comma separated", () => {
  const r = parseOk(fixture("workout-sets.csv"));

  it("groups sets into workouts and exercises", () => {
    expect(r.layout).toBe("workout-sets");
    expect(r.workouts.map((w) => w.name)).toEqual(["Push Day", "Cardio"]);
    const push = r.workouts[0];
    expect(push.notes).toBe('Felt strong, "new" gym');
    expect(push.start).toEqual({ date: "2024-01-15", time: "18:30", offsetMinutes: null });
    expect(push.end?.time).toBe("19:35");
    expect(push.exercises.map((e) => e.name)).toEqual(["Bench Press (Barbell)", "Lateral Raise (Dumbbell)", "Triceps Rope Pushdown", "Plank", "Zercher Carry Thing"]);
    expect(push.exercises[0].notes).toBe("Pause on chest");
  });

  it("drops a duplicated set row but keeps different sets with equal values", () => {
    expect(r.duplicateSets).toBe(1);
    const bench = r.workouts[0].exercises[0].sets;
    expect(bench).toHaveLength(3);
    expect(bench[0]).toEqual({ setType: "warmup", weightKg: 40, reps: 10, distanceM: null, durationSeconds: null, rpe: null });
    expect(bench[1]).toMatchObject({ weightKg: 80, reps: 8, rpe: 8 });
    expect(bench[2]).toMatchObject({ weightKg: 80, reps: 8, rpe: 8.5 });
  });

  it("reads set types, supersets, time and distance (km → m)", () => {
    const [, lateral, pushdown, plank, carry] = r.workouts[0].exercises;
    expect(lateral.superset).toBe("0");
    expect(pushdown.sets[0].setType).toBe("drop");
    expect(plank.sets[0]).toMatchObject({ durationSeconds: 60, weightKg: null, reps: null });
    expect(carry.sets[0]).toMatchObject({ setType: "failure", weightKg: 60, distanceM: 50 });
    expect(r.workouts[1].exercises[0].sets[0]).toMatchObject({ distanceM: 5200, durationSeconds: 1800 });
  });

  it("needs no questions when units are in the headers", () => {
    expect(r.needs).toEqual({ weightUnit: false, distanceUnit: false, dateOrder: false });
    expect(r.totalSets).toBe(8);
    expect(r.exerciseNames[0]).toEqual({ name: "Bench Press (Barbell)", sets: 3 });
    expect([r.firstDate, r.lastDate]).toEqual(["2024-01-15", "2024-01-16"]);
  });
});

describe("parseWorkoutCsv: semicolon variant", () => {
  it("asks for the weight unit, then converts lb to kg; reads decimal commas and quoted semicolons", () => {
    const text = fixture("workout-sets-semicolon.csv");
    expect(parseOk(text).needs.weightUnit).toBe(true);
    const r = parseOk(text, { weightUnit: "lb" });
    expect(r.delimiter).toBe(";");
    expect(r.skippedRows).toBe(1); // the rest-timer row
    const legs = r.workouts[0];
    expect(legs).toMatchObject({ name: "Legs", durationSeconds: 3900, start: { date: "2024-02-01", time: "07:00" } });
    const squat = legs.exercises[0];
    expect(squat.sets.map((s) => s.setType)).toEqual(["warmup", "normal", "normal"]);
    expect(squat.sets[1]).toMatchObject({ weightKg: 102.06, reps: 5, rpe: 8.5, distanceM: 0, durationSeconds: 0 });
    expect(squat.notes).toBe("Belt; knee sleeves");
    expect(legs.exercises[1].sets[0].weightKg).toBe(51.03); // 112.5 lb
    expect(r.workouts[1].exercises[0].sets.map((s) => s.reps)).toEqual([10, 8]);
  });
});

describe("parseWorkoutCsv: exercise log by date", () => {
  const r = parseOk(fixture("exercise-log.csv"));

  it("makes one workout per day and keeps repeated identical sets (no set numbers)", () => {
    expect(r.layout).toBe("exercise-log");
    expect(r.workouts.map((w) => [w.name, w.start.date, w.start.time])).toEqual([
      ["Imported workout", "2024-03-04", null],
      ["Imported workout", "2024-03-06", null],
    ]);
    const curl = r.workouts[0].exercises[0];
    expect(curl.sets).toHaveLength(3);
    expect(curl.sets[0].weightKg).toBe(29.48); // 65 lb
    expect(r.duplicateSets).toBe(0);
  });

  it("uses the per-row distance unit and h:mm:ss times", () => {
    const run = r.workouts[0].exercises[1];
    expect(run.sets[0]).toMatchObject({ distanceM: 3218.69, durationSeconds: 1200, weightKg: null });
    expect(run.notes).toBe("easy");
    expect(r.needs.distanceUnit).toBe(false);
  });
});

describe("parseWorkoutCsv: ambiguous dates and failures", () => {
  it("asks whether dates are day-first and applies the answer", () => {
    const text = fixture("slash-dates.csv");
    const dmy = parseOk(text, { weightUnit: "kg" });
    expect(dmy.needs.dateOrder).toBe(true);
    expect(dmy.workouts.map((w) => w.start.date)).toEqual(["2024-04-03", "2024-04-05"]);
    const mdy = parseOk(text, { weightUnit: "kg", dateOrder: "mdy" });
    expect(mdy.workouts.map((w) => w.start.date)).toEqual(["2024-03-04", "2024-05-04"]);
  });

  it("explains files it can't read", () => {
    expect(parseWorkoutCsv("")).toMatchObject({ ok: false });
    expect(parseWorkoutCsv("Date,Food,Calories\n2024-01-01,Rice,200")).toMatchObject({ ok: false, error: expect.stringMatching(/couldn't find workout columns/) });
    expect(parseWorkoutCsv("Date,Exercise,Reps\nnot a date,Squat,5")).toMatchObject({ ok: false, error: expect.stringMatching(/no sets/) });
  });
});

describe("times", () => {
  it("reads wall-clock times in the user's zone and keeps explicit offsets", () => {
    expect(instantOf({ date: "2024-01-15", time: "18:30", offsetMinutes: null }, "Asia/Kolkata").toISOString()).toBe("2024-01-15T13:00:00.000Z");
    expect(instantOf({ date: "2024-01-15", time: "18:30", offsetMinutes: 0 }, "Asia/Kolkata").toISOString()).toBe("2024-01-15T18:30:00.000Z");
    expect(instantOf({ date: "2024-07-01", time: "08:00", offsetMinutes: null }, "America/New_York").toISOString()).toBe("2024-07-01T12:00:00.000Z");
    // Date-only rows sit at midday so the day never shifts.
    expect(instantOf({ date: "2024-03-04", time: null, offsetMinutes: null }, "Pacific/Auckland").toISOString()).toBe("2024-03-03T23:00:00.000Z");
  });
});

const LIB: Record<string, string> = {
  "Bench Press (Barbell)": "barbell-bench-press",
  "Lateral Raise (Dumbbell)": "dumbbell-lateral-raise",
  "Triceps Rope Pushdown": "cable-triceps-pushdown",
  Plank: "plank",
  Running: "outdoor-run",
};

describe("buildImportPayload", () => {
  const parsed = parseOk(fixture("workout-sets.csv")).workouts;

  it("applies choices, skips skipped names, works out times and supersets", () => {
    const p = buildImportPayload(parsed, (n) => LIB[n] ?? null, "Asia/Kolkata");
    expect(p.skippedSets).toBe(1); // the unmatched carry
    expect(p.workouts).toHaveLength(2);
    const push = p.workouts[0];
    expect(push).toMatchObject({ name: "Push Day", startedAt: "2024-01-15T13:00:00.000Z", finishedAt: "2024-01-15T14:05:00.000Z" });
    expect(push.exercises.map((e) => [e.slug, e.superset])).toEqual([
      ["barbell-bench-press", null],
      ["dumbbell-lateral-raise", 1],
      ["cable-triceps-pushdown", 1],
      ["plank", null],
    ]);
    expect(importBatchSchema.safeParse({ batchId: "8a4e1a2e-3c1b-4f7e-9b44-2a7c5e0f1d23", workouts: p.workouts }).success).toBe(true);
  });

  it("merges names that map to one exercise and applies the 20-set and 20-exercise limits", () => {
    const sets = Array.from({ length: 15 }, () => ({ setType: "normal" as const, weightKg: 50, reps: 5, distanceM: null, durationSeconds: null, rpe: null }));
    const many = Array.from({ length: 23 }, (_, i) => ({ name: `Ex ${i}`, notes: null, superset: null, sets: sets.slice(0, 1) }));
    const p = buildImportPayload(
      [
        { ...parsed[0], exercises: [{ name: "A", notes: null, superset: null, sets }, { name: "B", notes: null, superset: null, sets }] },
        { ...parsed[1], exercises: many },
      ],
      (n) => (n === "A" || n === "B" ? "barbell-bench-press" : `slug-${n.slice(3)}`),
      "UTC",
    );
    expect(p.workouts[0].exercises).toHaveLength(1);
    expect(p.workouts[0].exercises[0].sets).toHaveLength(20);
    expect(p.workouts[1].exercises).toHaveLength(20);
    expect(p.skippedSets).toBe(10 + 3);
    expect(p.skippedExercises).toBe(3);
  });

  it("drops workouts with nothing left, truncates long names and ignores impossible end times", () => {
    const w = { ...parsed[0], name: "x".repeat(60), end: { date: "2024-01-14", time: "10:00", offsetMinutes: null } };
    const p = buildImportPayload([w, parsed[1]], (n) => (n === "Plank" ? "plank" : null), "UTC");
    expect(p.skippedWorkouts).toBe(1);
    expect(p.workouts).toHaveLength(1);
    expect(p.workouts[0].name).toHaveLength(40);
    expect(p.workouts[0].finishedAt).toBeNull();
  });
});

describe("chunkWorkouts", () => {
  const w = (sets: number): ImportWorkoutInput => ({
    name: "W",
    notes: null,
    startedAt: "2024-01-01T10:00:00.000Z",
    finishedAt: null,
    exercises: [{ slug: "plank", notes: null, superset: null, sets: Array.from({ length: sets }, () => ({ setType: "normal", weightKg: null, reps: null, distanceM: null, durationSeconds: 30, rpe: null })) }],
  });

  it("splits by workout count and by set count", () => {
    expect(chunkWorkouts(Array.from({ length: 250 }, () => w(1))).map((b) => b.length)).toEqual([100, 100, 50]);
    expect(chunkWorkouts([w(10), w(10), w(10)], 100, 25).map((b) => b.length)).toEqual([2, 1]);
    expect(chunkWorkouts([])).toEqual([]);
  });
});

describe("cleanSetValues", () => {
  const s = (v: Partial<Parameters<typeof cleanSetValues>[1]>) => ({ setType: "normal" as const, weightKg: null, reps: null, distanceM: null, durationSeconds: null, rpe: null, ...v });

  it("keeps only the values the tracking type uses", () => {
    expect(cleanSetValues("weight_reps", s({ weightKg: 80.123, reps: 8, durationSeconds: 0, distanceM: 0 }))).toEqual({ weightKg: 80.12, reps: 8, durationSeconds: null, distanceM: null });
    expect(cleanSetValues("bodyweight_reps", s({ weightKg: 0, reps: 10 }))).toEqual({ weightKg: null, reps: 10, durationSeconds: null, distanceM: null });
  });

  it("stores a missing weight on a weight lift as 0 kg and turns negative assistance positive", () => {
    expect(cleanSetValues("weight_reps", s({ reps: 10 }))?.weightKg).toBe(0);
    expect(cleanSetValues("assisted_bodyweight", s({ weightKg: -20, reps: 8 }))?.weightKg).toBe(20);
    expect(cleanSetValues("weight_reps", s({ weightKg: -20, reps: 8 }))).toBeNull();
  });

  it("rejects sets missing what the type needs", () => {
    expect(cleanSetValues("weight_reps", s({ weightKg: 50 }))).toBeNull();
    expect(cleanSetValues("duration", s({ reps: 10 }))).toBeNull();
    expect(cleanSetValues("weight_distance", s({ weightKg: 40 }))).toBeNull();
    expect(cleanSetValues("distance_duration", s({ durationSeconds: 600 }))).toMatchObject({ durationSeconds: 600 });
  });
});

describe("buildImportRows", () => {
  const types = new Map<string, TrackingType>([
    ["barbell-bench-press", "weight_reps"],
    ["plank", "duration"],
    ["outdoor-run", "distance_duration"],
    ["dumbbell-lateral-raise", "weight_reps"],
    ["cable-triceps-pushdown", "weight_reps"],
  ]);
  let n = 0;
  const ctx = (over: Partial<Parameters<typeof buildImportRows>[1]> = {}) => ({
    userId: "user-1",
    batchId: "8a4e1a2e-3c1b-4f7e-9b44-2a7c5e0f1d23",
    timeZone: "Asia/Kolkata",
    now: new Date("2026-12-22T10:00:00Z"),
    types,
    existing: new Set<string>(),
    newId: () => `log-${++n}`,
    ...over,
  });
  const payload = buildImportPayload(parseOk(fixture("workout-sets.csv")).workouts, (x) => LIB[x] ?? null, "Asia/Kolkata").workouts;

  it("builds finished workouts tagged with the batch, with exercises and numbered sets", () => {
    n = 0;
    const rows = buildImportRows(payload, ctx());
    expect(rows.counts).toEqual({ workouts: 2, sets: 7, alreadyThere: 0, future: 0, invalidSets: 0 });
    expect(rows.logs[0]).toEqual({
      id: "log-1",
      user_id: "user-1",
      name: "Push Day",
      notes: 'Felt strong, "new" gym',
      performed_on: "2024-01-15",
      started_at: "2024-01-15T13:00:00.000Z",
      finished_at: "2024-01-15T14:05:00.000Z",
      duration_seconds: 3900,
      import_batch: "8a4e1a2e-3c1b-4f7e-9b44-2a7c5e0f1d23",
    });
    expect(rows.exercises.filter((e) => e.workout_log_id === "log-1").map((e) => [e.position, e.exercise_slug, e.target_sets, e.superset_group])).toEqual([
      [1, "barbell-bench-press", 3, null],
      [2, "dumbbell-lateral-raise", 1, 1],
      [3, "cable-triceps-pushdown", 1, 1],
      [4, "plank", 1, null],
    ]);
    const bench = rows.sets.filter((s) => s.exercise_slug === "barbell-bench-press");
    expect(bench.map((s) => [s.position, s.set_number, s.set_type, s.weight_kg, s.reps, s.rpe])).toEqual([
      [1, 1, "warmup", 40, 10, null],
      [1, 2, "normal", 80, 8, 8],
      [1, 3, "normal", 80, 8, 8.5],
    ]);
    expect(rows.sets.find((s) => s.exercise_slug === "plank")).toMatchObject({ duration_seconds: 60, reps: null, weight_kg: null, rpe: null });
    expect(rows.sets.find((s) => s.exercise_slug === "outdoor-run")).toMatchObject({ distance_m: 5200, duration_seconds: 1800 });
  });

  it("dates each set at the workout's start (a second apart), so history and previous values stay in order", () => {
    const rows = buildImportRows([payload[0]], ctx());
    expect(rows.sets.slice(0, 3).map((s) => s.created_at)).toEqual(["2024-01-15T13:00:00.000Z", "2024-01-15T13:00:01.000Z", "2024-01-15T13:00:02.000Z"]);
  });

  it("drops out-of-range values instead of failing (150 reps, a run read in the wrong unit)", () => {
    const w: ImportWorkoutInput = {
      ...payload[0],
      exercises: [
        { slug: "barbell-bench-press", notes: null, superset: null, sets: [{ ...payload[0].exercises[0].sets[1], reps: 150 }, payload[0].exercises[0].sets[1]] },
        { slug: "outdoor-run", notes: null, superset: null, sets: [{ setType: "normal", weightKg: null, reps: null, distanceM: 5_000_000, durationSeconds: 1800, rpe: null }] },
      ],
    };
    const rows = buildImportRows([w], ctx());
    expect(rows.counts).toMatchObject({ workouts: 1, sets: 1, invalidSets: 2 });
  });

  it("uses the start time for both ends when the length is unknown", () => {
    const rows = buildImportRows([{ ...payload[0], finishedAt: null }], ctx());
    expect(rows.logs[0]).toMatchObject({ finished_at: rows.logs[0].started_at, duration_seconds: null });
  });

  it("skips workouts already in history, repeated in the batch, or in the future", () => {
    const existing = new Set([existingKey("2024-01-15T13:00:00.000Z", "Push Day")]);
    const future = { ...payload[1], startedAt: "2027-01-01T00:00:00.000Z", finishedAt: null };
    const rows = buildImportRows([payload[0], payload[1], payload[1], future], ctx({ existing }));
    expect(rows.counts).toMatchObject({ workouts: 1, alreadyThere: 2, future: 1 });
  });

  it("works out the date in the user's zone", () => {
    const late = { ...payload[1], startedAt: "2024-01-15T20:00:00.000Z", finishedAt: null };
    expect(buildImportRows([late], ctx()).logs[0].performed_on).toBe("2024-01-16");
    expect(buildImportRows([late], ctx({ timeZone: "America/New_York" })).logs[0].performed_on).toBe("2024-01-15");
  });

  it("drops sets that don't fit the exercise in the database and exercises the user can't see", () => {
    const w: ImportWorkoutInput = {
      ...payload[0],
      exercises: [
        { slug: "plank", notes: null, superset: null, sets: [{ setType: "normal", weightKg: null, reps: 10, distanceM: null, durationSeconds: null, rpe: null }] },
        { slug: "custom-someone-else", notes: null, superset: null, sets: payload[0].exercises[0].sets },
        payload[0].exercises[0],
      ],
    };
    const rows = buildImportRows([w], ctx());
    expect(rows.counts).toMatchObject({ workouts: 1, sets: 3, invalidSets: 4 });
    expect(rows.exercises.map((e) => [e.position, e.exercise_slug])).toEqual([[1, "barbell-bench-press"]]);
    expect(rows.sets.every((s) => s.position === 1)).toBe(true);
  });

  it("clears a superset group left with one exercise", () => {
    const w: ImportWorkoutInput = { ...payload[0], exercises: [payload[0].exercises[1], payload[0].exercises[0]] };
    expect(buildImportRows([w], ctx()).exercises.map((e) => e.superset_group)).toEqual([null, null]);
  });
});

describe("summariseImportBatches", () => {
  it("groups imported workouts by batch, newest import first", () => {
    const rows = [
      { import_batch: "a", performed_on: "2024-01-15", created_at: "2026-12-01T10:00:00Z" },
      { import_batch: "a", performed_on: "2023-06-01", created_at: "2026-12-01T10:00:02Z" },
      { import_batch: "b", performed_on: "2024-05-05", created_at: "2026-12-20T09:00:00Z" },
      { import_batch: null, performed_on: "2024-05-05", created_at: "2026-12-20T09:00:00Z" },
    ];
    expect(summariseImportBatches(rows)).toEqual([
      { batchId: "b", workouts: 1, firstDate: "2024-05-05", lastDate: "2024-05-05", importedAt: "2026-12-20T09:00:00Z" },
      { batchId: "a", workouts: 2, firstDate: "2023-06-01", lastDate: "2024-01-15", importedAt: "2026-12-01T10:00:02Z" },
    ]);
  });
});

describe("countFittingSets", () => {
  it("counts sets that fit their exercise's tracking type", () => {
    const w: ImportWorkoutInput = {
      name: "W",
      notes: null,
      startedAt: "2024-01-01T10:00:00.000Z",
      finishedAt: null,
      exercises: [
        { slug: "pull-up", notes: null, superset: null, sets: [{ setType: "normal", weightKg: 20, reps: 8, distanceM: null, durationSeconds: null, rpe: null }] },
        { slug: "plank", notes: null, superset: null, sets: [{ setType: "normal", weightKg: null, reps: 10, distanceM: null, durationSeconds: null, rpe: null }] },
        { slug: "unknown", notes: null, superset: null, sets: [{ setType: "normal", weightKg: null, reps: 10, distanceM: null, durationSeconds: null, rpe: null }] },
      ],
    };
    const types: Record<string, TrackingType> = { "pull-up": "bodyweight_reps", plank: "duration" };
    expect(countFittingSets([w], (s) => types[s])).toEqual({ fit: 1, unfit: 2 });
  });
});
