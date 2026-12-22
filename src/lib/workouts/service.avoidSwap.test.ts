import { describe, expect, it, vi } from "vitest";

/** Exercises to avoid apply as soon as a plan session starts (Phase 17); routines are left as the user made them. */
vi.mock("server-only", () => ({}));
vi.mock("./queries", () => ({ getOpenWorkout: vi.fn(async () => null) }));
vi.mock("./settingsQueries", () => ({ getWorkoutSettings: vi.fn(async () => ({ avoidExercises: ["barbell-back-squat"] })) }));
const rowsFor = vi.fn(async (_s: unknown, _u: unknown, planned: { exercise_slug: string }[]) => planned.map((p) => ({ ...p, targets: [] })));
const plannerInputs = vi.fn(async () => ({ history: new Map(), prefs: new Map(), info: () => null, units: { weight: "kg", distance: "km" } }));
vi.mock("./begin.server", () => ({ rowsFor, plannerInputs }));
vi.mock("./routineQueries", () => ({
  getRoutine: vi.fn(async () => ({
    id: "r1",
    name: "Legs",
    exercises: [{ exerciseSlug: "barbell-back-squat", position: 1, sets: [{ type: "normal" }], restSeconds: 120, supersetGroup: null, notes: "" }],
  })),
}));

const { startWorkoutFor } = await import("./service.server");

function fakeDb() {
  const inserts: { table: string; values: unknown }[] = [];
  const result = (data: unknown) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "order"]) q[m] = () => q;
    q.maybeSingle = async () => ({ data, error: null });
    q.then = (res: (v: unknown) => unknown) => Promise.resolve({ data, error: null }).then(res);
    return q;
  };
  const supabase = {
    from: (table: string) => {
      if (table === "program_sessions") return result({ id: "s1", kind: "lifting", program_id: "p1", name: "Legs A" });
      if (table === "workout_programs") return result(null);
      if (table === "program_exercises")
        return result([
          { exercise_slug: "barbell-back-squat", position: 1, sets: 4, rep_min: 5, rep_max: 8, rest_seconds: 180 },
          { exercise_slug: "romanian-deadlift", position: 2, sets: 3, rep_min: 8, rep_max: 10, rest_seconds: 120 },
        ]);
      return {
        insert: (values: unknown) => {
          inserts.push({ table, values });
          return {
            select: () => ({ single: async () => ({ data: { id: "w1" }, error: null }) }),
            then: (res: (v: unknown) => unknown) => Promise.resolve({ error: null }).then(res),
          };
        },
      };
    },
  };
  return { inserts, ctx: { supabase: supabase as never, userId: "u1", today: "2026-12-01" } };
}

describe("startWorkoutFor: exercises to avoid", () => {
  it("swaps an avoided plan exercise before targets are planned, keeping its sets, reps and rest", async () => {
    const { inserts, ctx } = fakeDb();
    expect(await startWorkoutFor(ctx, { kind: "session", id: "s1" })).toMatchObject({ ok: true, id: "w1" });
    const planned = rowsFor.mock.calls.at(-1)![2];
    expect(planned[0].exercise_slug).not.toBe("barbell-back-squat");
    expect(planned[0]).toMatchObject({ position: 1, sets: 4, rep_min: 5, rep_max: 8, rest_seconds: 180 });
    expect(planned[1].exercise_slug).toBe("romanian-deadlift");
    const rows = inserts.find((i) => i.table === "workout_exercises")!.values as { exercise_slug: string }[];
    expect(rows.map((r) => r.exercise_slug)).toEqual(planned.map((p) => p.exercise_slug));
  });

  it("leaves routines alone: a routine is the user's own choice", async () => {
    const { inserts, ctx } = fakeDb();
    await startWorkoutFor(ctx, { kind: "routine", id: "r1" });
    const rows = inserts.find((i) => i.table === "workout_exercises")!.values as { exercise_slug: string }[];
    expect(rows.map((r) => r.exercise_slug)).toEqual(["barbell-back-squat"]);
  });
});
