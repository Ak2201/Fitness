import { beforeEach, describe, expect, it, vi } from "vitest";

/** Live-workout exercise options with a fake Supabase: what gets written, and the friendly refusals. */
type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let respond: (op: Op) => { data?: unknown; error?: { code: string } | null } = () => ({});

function builder(op: Op) {
  const b: Record<string, unknown> = {};
  for (const m of ["select", "insert", "update", "upsert", "delete", "eq", "neq", "in", "is", "not", "order", "limit", "maybeSingle", "single"]) {
    b[m] = (...args: unknown[]) => {
      op.calls.push([m, args]);
      return b;
    };
  }
  b.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: null, ...respond(op) });
  return b;
}
const fake = {
  from(table: string) {
    const op: Op = { table, calls: [] };
    ops.push(op);
    return builder(op);
  },
};
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fake, userId: "user-1" }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/time/server", () => ({ getUserToday: async () => "2026-12-22" }));
const logged: unknown[][] = [];
vi.mock("@/lib/log", () => ({ logFailure: (...a: unknown[]) => logged.push(a) }));
const planned: unknown[] = [];
vi.mock("@/lib/workouts/begin.server", () => ({
  rowsFor: async (_s: unknown, _u: unknown, p: { exercise_slug: string; rest_seconds: number }[]) => {
    planned.push(...p);
    return p.map((x) => ({ ...x, targets: [] }));
  },
  insertWorkout: vi.fn(),
  saveRows: vi.fn(),
}));

const { addExercise, pinExerciseNote, setRestTime, supersetWith } = await import("./actions");

const W = "11111111-1111-4111-8111-111111111111";
const id = (n: number) => `0000000${n}-0000-4000-8000-000000000000`;
const has = (op: Op, method: string) => op.calls.some(([m]) => m === method);
const arg = (op: Op | undefined, method: string) => op?.calls.find(([m]) => m === method)?.[1][0] as Record<string, unknown> | undefined;
const eqId = (op: Op) => op.calls.find(([m, a]) => m === "eq" && a[0] === "id")?.[1][1];
const updates = () => ops.filter((o) => o.table === "workout_exercises" && has(o, "update"));

beforeEach(() => {
  ops.length = 0;
  logged.length = 0;
  planned.length = 0;
  respond = () => ({});
});

describe("addExercise", () => {
  it("uses the default rest from Workout settings", async () => {
    respond = (op) => {
      if (op.table === "profiles") return { data: { workout_settings: { defaultRestSeconds: 75 } } };
      if (op.table === "workout_exercises" && has(op, "insert")) return { data: { id: id(9) } };
      if (op.table === "workout_exercises") return { data: [] };
      return {};
    };
    expect(await addExercise({ workoutId: W, exerciseSlug: "barbell-bench-press" })).toEqual({ ok: true, id: id(9) });
    expect(planned).toMatchObject([{ exercise_slug: "barbell-bench-press", rest_seconds: 75 }]);
  });
});

describe("setRestTime", () => {
  it("saves the warm-up rest with the normal rest, and remembers both", async () => {
    respond = (op) => (op.table === "workout_exercises" ? { data: { exercise_slug: "barbell-bench-press" } } : {});
    expect(await setRestTime({ id: id(1), restSeconds: 120, warmupRestSeconds: 45, remember: true })).toEqual({ ok: true });
    expect(arg(updates()[0], "update")).toEqual({ rest_seconds: 120, warmup_rest_seconds: 45 });
    const pref = ops.find((o) => o.table === "exercise_prefs");
    expect(arg(pref, "upsert")).toEqual({ user_id: "user-1", exercise_slug: "barbell-bench-press", rest_seconds: 120, warmup_rest_seconds: 45 });
  });

  it("Off stores null; leaving the warm-up rest out doesn't touch it", async () => {
    respond = (op) => (op.table === "workout_exercises" ? { data: { exercise_slug: "barbell-bench-press" } } : {});
    await setRestTime({ id: id(1), restSeconds: 90, warmupRestSeconds: null, remember: false });
    expect(arg(updates()[0], "update")).toEqual({ rest_seconds: 90, warmup_rest_seconds: null });
    expect(ops.some((o) => o.table === "exercise_prefs")).toBe(false);
    ops.length = 0;
    await setRestTime({ id: id(1), restSeconds: 90, remember: false });
    expect(arg(updates()[0], "update")).toEqual({ rest_seconds: 90 });
  });
});

describe("supersetWith", () => {
  const list = [
    { id: id(1), position: 1, exercise_slug: "a", superset_group: null },
    { id: id(2), position: 2, exercise_slug: "b", superset_group: null },
    { id: id(3), position: 3, exercise_slug: "c", superset_group: null },
  ];
  beforeEach(() => {
    respond = (op) => {
      if (op.table !== "workout_exercises" || has(op, "update")) return {};
      return has(op, "maybeSingle") ? { data: { workout_log_id: W } } : { data: list };
    };
  });

  it("groups with a later exercise and moves it up next to this one", async () => {
    expect(await supersetWith({ id: id(1), withIds: [id(3)] })).toEqual({ ok: true });
    const writes = Object.fromEntries(updates().map((o) => [eqId(o), arg(o, "update")]));
    expect(writes).toEqual({
      [id(1)]: { superset_group: 1 },
      [id(3)]: { position: 2, superset_group: 1 },
      [id(2)]: { position: 3 },
    });
  });

  it("refuses ids that aren't in the workout and writes nothing", async () => {
    const r = await supersetWith({ id: id(1), withIds: [id(7)] });
    expect(r).toEqual({ ok: false, error: "The exercise list changed. Please try again." });
    expect(updates()).toHaveLength(0);
  });

  it("validates input", async () => {
    expect(await supersetWith({ id: id(1), withIds: [] })).toMatchObject({ ok: false });
  });
});

describe("pinExerciseNote", () => {
  beforeEach(() => {
    respond = (op) => (op.table === "workout_exercises" && has(op, "maybeSingle") ? { data: { id: id(1), exercise_slug: "barbell-bench-press" } } : {});
  });

  it("pins the note to the exercise and clears this workout's copy", async () => {
    expect(await pinExerciseNote({ id: id(1), note: " Seat 4 " })).toEqual({ ok: true });
    expect(arg(ops.find((o) => o.table === "exercise_prefs"), "upsert")).toEqual({ user_id: "user-1", exercise_slug: "barbell-bench-press", note: "Seat 4" });
    expect(arg(updates()[0], "update")).toEqual({ notes: null });
  });

  it("unpin clears the pinned note only", async () => {
    expect(await pinExerciseNote({ id: id(1), note: null })).toEqual({ ok: true });
    expect(arg(ops.find((o) => o.table === "exercise_prefs"), "upsert")).toMatchObject({ note: null });
    expect(updates()).toHaveLength(0);
  });

  it("logs failures without the note text", async () => {
    respond = (op) => {
      if (op.table === "workout_exercises") return { data: { id: id(1), exercise_slug: "barbell-bench-press" } };
      return { error: { code: "42501" } };
    };
    expect(await pinExerciseNote({ id: id(1), note: "secret words" })).toMatchObject({ ok: false });
    expect(JSON.stringify(logged)).not.toContain("secret");
  });
});
