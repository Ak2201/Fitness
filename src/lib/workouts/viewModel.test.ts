import { describe, expect, it } from "vitest";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import { buildLoggerExercises, formatElapsed, liveStats, parseTargets } from "./viewModel";

const info = (slug: string) => EXERCISES_BY_SLUG.get(slug) ?? null;
const row = (over: Partial<Parameters<typeof buildLoggerExercises>[0]["rows"][number]> = {}) => ({
  id: "we1",
  position: 1,
  exercise_slug: "barbell-bench-press",
  target_sets: 3,
  rep_min: 6,
  rep_max: 10,
  rest_seconds: 150,
  superset_group: null,
  notes: null,
  targets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: 10, reps: 9 })),
  target_reason: "add_reps",
  target_note: "↑ +1 rep",
  ...over,
});

describe("buildLoggerExercises", () => {
  it("combines the stored targets, last session and bests", () => {
    const history = new Map([["barbell-bench-press", [{ date: "2026-11-30", isDeload: false, sets: [{ weightKg: 10, reps: 8, rpe: null, targetReps: null }] }]]]);
    const bests = new Map([["barbell-bench-press", { heaviestKg: 10, bestE1RM: 12.7, bestSetVolume: 80 }]]);
    const [ex] = buildLoggerExercises({ rows: [row()], saved: [], history, bests, info });
    expect(ex).toMatchObject({
      id: "we1",
      name: "Barbell Bench Press",
      equipment: "barbell",
      targetSets: 3,
      reason: "add_reps",
      previous: [{ weightKg: 10, reps: 8 }],
      lastDate: "2026-11-30",
      bests: { heaviestKg: 10 },
    });
    expect(ex.targets).toHaveLength(3);
  });

  it("orders by position, attaches saved sets in order and includes sets without a row", () => {
    const saved = [
      { id: "s2", exercise_slug: "barbell-bench-press", set_number: 2, weight_kg: 10, reps: 9, rpe: null, set_type: "normal" as const },
      { id: "s1", exercise_slug: "barbell-bench-press", set_number: 1, weight_kg: 10, reps: 9, rpe: 8, set_type: "normal" as const },
      { id: "x1", exercise_slug: "push-up", set_number: 1, weight_kg: 0, reps: 20, rpe: null, set_type: "normal" as const },
    ];
    const ex = buildLoggerExercises({
      rows: [row({ id: "b", position: 2, exercise_slug: "pull-up" }), row({ id: "a", position: 1 })],
      saved,
      history: new Map(),
      bests: new Map(),
      info,
    });
    expect(ex.map((e) => e.id)).toEqual(["a", "b", null]);
    expect(ex[0].saved.map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(ex[2]).toMatchObject({ name: "Push-Up", targetSets: 1, repMax: null, targets: [] });
  });
});

describe("parseTargets", () => {
  it("keeps valid targets and drops junk", () => {
    expect(parseTargets([{ setNumber: 1, weightKg: null, reps: 10 }, { setNumber: "x" }, null, { setNumber: 2, weightKg: "9", reps: 1 }])).toEqual([
      { setNumber: 1, weightKg: null, reps: 10 },
    ]);
    expect(parseTargets("nope")).toEqual([]);
  });
});

describe("liveStats / formatElapsed", () => {
  it("counts working sets and volume", () => {
    expect(liveStats([{ weightKg: 100, reps: 5, setType: "normal" }, { weightKg: 60, reps: 10, setType: "warmup" }, { weightKg: 80, reps: 8, setType: "drop" }])).toEqual({ setsDone: 2, volumeKg: 1140 });
  });
  it("formats elapsed time", () => {
    expect(formatElapsed(65)).toBe("1:05");
    expect(formatElapsed(3909)).toBe("1:05:09");
    expect(formatElapsed(-3)).toBe("0:00");
  });
});
