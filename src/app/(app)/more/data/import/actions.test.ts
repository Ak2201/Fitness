import { beforeEach, describe, expect, it, vi } from "vitest";

type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let respond: (op: Op) => { data?: unknown; error?: { code: string } | null; count?: number };

function fakeSupabase() {
  return {
    from(table: string) {
      const op: Op = { table, calls: [] };
      ops.push(op);
      const b: Record<string, unknown> = {};
      for (const m of ["select", "insert", "delete", "eq", "in", "is"]) {
        b[m] = (...args: unknown[]) => {
          op.calls.push([m, args]);
          return b;
        };
      }
      b.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: null, ...respond(op) });
      return b;
    },
  };
}

vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fakeSupabase(), userId: "user-1" }) }));
vi.mock("@/lib/time/server", () => ({ getUserTimeZone: async () => "Asia/Kolkata" }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const errors = vi.spyOn(console, "error").mockImplementation(() => {});

const actions = await import("./actions");
const call = (op: Op | undefined, m: string) => op?.calls.find(([x]) => x === m)?.[1];
const find = (table: string, m: string) => ops.find((o) => o.table === table && call(o, m));

const BATCH = "8a4e1a2e-3c1b-4f7e-9b44-2a7c5e0f1d23";
const set = (v: Record<string, unknown> = {}) => ({ setType: "normal", weightKg: 80, reps: 8, distanceM: null, durationSeconds: null, rpe: 8, ...v });
const workout = (v: Record<string, unknown> = {}) => ({
  name: "Push Day",
  notes: null,
  startedAt: "2024-01-15T13:00:00.000Z",
  finishedAt: "2024-01-15T14:05:00.000Z",
  exercises: [
    { slug: "barbell-bench-press", notes: "Pause", superset: null, sets: [set({ setType: "warmup", weightKg: 40, reps: 10, rpe: null }), set(), set({ reps: null })] },
    { slug: "plank", notes: null, superset: null, sets: [set({ weightKg: null, reps: null, durationSeconds: 60, rpe: null })] },
  ],
  ...v,
});

beforeEach(() => {
  ops.length = 0;
  errors.mockClear();
  respond = (op) => {
    if (op.table === "exercises" && call(op, "select")) {
      return {
        data: [
          { slug: "barbell-bench-press", tracking_type: "weight_reps" },
          { slug: "plank", tracking_type: "duration" },
        ],
      };
    }
    if (op.table === "workout_logs" && call(op, "select")) return { data: [] };
    return {};
  };
});

describe("importWorkoutBatch", () => {
  it("inserts finished workouts, their exercises and sets, tagged with the batch, and returns counts", async () => {
    const r = await actions.importWorkoutBatch({ batchId: BATCH, workouts: [workout()] });
    expect(r).toEqual({ ok: true, workouts: 1, sets: 3, alreadyThere: 0, future: 0, invalidSets: 1 });

    expect(call(find("exercises", "select"), "in")).toEqual(["slug", ["barbell-bench-press", "plank"]]);
    const existing = find("workout_logs", "select")!;
    expect(call(existing, "eq")).toEqual(["user_id", "user-1"]);
    expect(call(existing, "in")).toEqual(["started_at", ["2024-01-15T13:00:00.000Z"]]);

    const [log] = call(find("workout_logs", "insert"), "insert")![0] as Record<string, unknown>[];
    expect(log).toMatchObject({
      user_id: "user-1",
      name: "Push Day",
      performed_on: "2024-01-15",
      started_at: "2024-01-15T13:00:00.000Z",
      finished_at: "2024-01-15T14:05:00.000Z",
      duration_seconds: 3900,
      import_batch: BATCH,
      logged_from: "import", // never offered to the Apple Health save
    });
    const exRows = call(find("workout_exercises", "insert"), "insert")![0] as Record<string, unknown>[];
    expect(exRows.map((e) => [e.workout_log_id, e.position, e.exercise_slug, e.target_sets])).toEqual([
      [log.id, 1, "barbell-bench-press", 2],
      [log.id, 2, "plank", 1],
    ]);
    const setRows = call(find("workout_sets", "insert"), "insert")![0] as Record<string, unknown>[];
    expect(setRows.map((s) => [s.exercise_slug, s.set_number, s.set_type, s.weight_kg, s.reps, s.duration_seconds])).toEqual([
      ["barbell-bench-press", 1, "warmup", 40, 10, null],
      ["barbell-bench-press", 2, "normal", 80, 8, null],
      ["plank", 1, "normal", null, null, 60],
    ]);
  });

  it("skips workouts already in history and writes nothing when none are left", async () => {
    const base = respond;
    respond = (op) => (op.table === "workout_logs" && call(op, "select") ? { data: [{ id: "x", started_at: "2024-01-15T13:00:00+00:00", name: "Push Day", import_batch: null }] } : base(op));
    expect(await actions.importWorkoutBatch({ batchId: BATCH, workouts: [workout()] })).toMatchObject({ ok: true, workouts: 0, alreadyThere: 1 });
    expect(find("workout_logs", "insert")).toBeUndefined();
  });

  it("leaves out a set with impossible values and imports the rest", async () => {
    const w = workout({ exercises: [{ slug: "barbell-bench-press", notes: null, superset: null, sets: [set({ reps: 150 }), set(), set({ weightKg: 5000 })] }] });
    expect(await actions.importWorkoutBatch({ batchId: BATCH, workouts: [w] })).toEqual({ ok: true, workouts: 1, sets: 1, alreadyThere: 0, future: 0, invalidSets: 2 });
  });

  it("a retry of the same import replaces what it saved before instead of skipping it", async () => {
    const base = respond;
    respond = (op) =>
      op.table === "workout_logs" && call(op, "select")
        ? { data: [{ id: "old-1", started_at: "2024-01-15T13:00:00+00:00", name: "Push Day", import_batch: BATCH }] }
        : base(op);
    expect(await actions.importWorkoutBatch({ batchId: BATCH, workouts: [workout()] })).toMatchObject({ ok: true, workouts: 1, alreadyThere: 0 });
    const del = find("workout_logs", "delete")!;
    expect(call(del, "in")).toEqual(["id", ["old-1"]]);
    expect(del.calls.filter(([m]) => m === "eq").map(([, a]) => a)).toEqual([
      ["user_id", "user-1"],
      ["import_batch", BATCH],
    ]);
    expect(ops.findIndex((o) => o === del)).toBeLessThan(ops.findIndex((o) => o.table === "workout_logs" && call(o, "insert")));
  });

  it("ignores exercises the user can't see (custom ones of another account)", async () => {
    const w = workout({ exercises: [{ slug: "custom-0123456789", notes: null, superset: null, sets: [set()] }, workout().exercises[1]] });
    expect(await actions.importWorkoutBatch({ batchId: BATCH, workouts: [w] })).toMatchObject({ workouts: 1, sets: 1, invalidSets: 1 });
  });

  it("removes the batch's workouts again if the sets can't be saved", async () => {
    const base = respond;
    respond = (op) => (op.table === "workout_sets" ? { error: { code: "23514" } } : base(op));
    const r = await actions.importWorkoutBatch({ batchId: BATCH, workouts: [workout()] });
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/Nothing from this part was saved/) });
    const del = find("workout_logs", "delete")!;
    const ids = (call(find("workout_logs", "insert"), "insert")![0] as { id: string }[]).map((l) => l.id);
    expect(call(del, "in")).toEqual(["id", ids]);
    expect(errors).toHaveBeenCalledWith("[import] sets failed", "23514");
  });

  it("validates the batch before touching the database", async () => {
    const tooMany = Array.from({ length: 101 }, () => workout());
    expect((await actions.importWorkoutBatch({ batchId: BATCH, workouts: tooMany })).ok).toBe(false);
    expect((await actions.importWorkoutBatch({ batchId: "nope", workouts: [workout()] })).ok).toBe(false);
    expect((await actions.importWorkoutBatch({ batchId: BATCH, workouts: [workout({ startedAt: "yesterday" })] })).ok).toBe(false);
    const bigSets = Array.from({ length: 21 }, () => set());
    expect((await actions.importWorkoutBatch({ batchId: BATCH, workouts: [workout({ exercises: [{ slug: "plank", notes: null, superset: null, sets: bigSets }] })] })).ok).toBe(false);
    expect((await actions.importWorkoutBatch({ batchId: BATCH, workouts: [workout({ exercises: [{ slug: "Bad Slug", notes: null, superset: null, sets: [set()] }] })] })).ok).toBe(false);
    expect(ops).toHaveLength(0);
  });
});

describe("createImportExercises", () => {
  const ex = { name: "Zercher Squat", primaryMuscle: "quads", equipment: "barbell", mechanic: "compound", trackingType: "weight_reps" };

  it("creates new custom exercises for the signed-in user and reuses ones with the same name and type", async () => {
    respond = (op) => (op.table === "exercises" && call(op, "select") ? { data: [{ slug: "custom-aaaaaaaaaa", name: "zercher squats", tracking_type: "weight_reps" }] } : {});
    const r = await actions.createImportExercises({ exercises: [ex, { ...ex, name: "Sled Push", primaryMuscle: "quads", trackingType: "weight_distance" }] });
    if (!r.ok) throw new Error(r.error);
    expect(r.slugs["Zercher Squat"]).toBe("custom-aaaaaaaaaa");
    expect(r.slugs["Sled Push"]).toMatch(/^custom-[0-9a-f]{10}$/);
    const rows = call(find("exercises", "insert"), "insert")![0] as Record<string, unknown>[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ slug: r.slugs["Sled Push"], name: "Sled Push", user_id: "user-1", tracking_type: "weight_distance", pattern: "squat", level: "beginner" });
    expect(call(find("exercises", "select"), "eq")).toEqual(["user_id", "user-1"]);
  });

  it("validates names and fields", async () => {
    expect((await actions.createImportExercises({ exercises: [{ ...ex, name: "x" }] })).ok).toBe(false);
    expect((await actions.createImportExercises({ exercises: [{ ...ex, primaryMuscle: "toes" }] })).ok).toBe(false);
    expect((await actions.createImportExercises({ exercises: [] })).ok).toBe(false);
    expect(ops).toHaveLength(0);
  });
});

describe("undoImport", () => {
  it("deletes only that batch of the signed-in user's workouts", async () => {
    respond = () => ({ count: 12 });
    expect(await actions.undoImport({ batchId: BATCH })).toEqual({ ok: true, deleted: 12 });
    const del = find("workout_logs", "delete")!;
    expect(del.calls.filter(([m]) => m === "eq").map(([, a]) => a)).toEqual([
      ["user_id", "user-1"],
      ["import_batch", BATCH],
    ]);
  });

  it("rejects a bad id and reports failures without data", async () => {
    expect((await actions.undoImport({ batchId: "x" })).ok).toBe(false);
    respond = () => ({ error: { code: "42501" } });
    expect(await actions.undoImport({ batchId: BATCH })).toMatchObject({ ok: false });
    expect(errors).toHaveBeenCalledWith("[import] undo failed", "42501");
  });
});
