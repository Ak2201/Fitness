import { beforeEach, describe, expect, it, vi } from "vitest";

type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let respond: (op: Op) => { data?: unknown; error?: { code: string } | null; count?: number | null };

function builder(op: Op) {
  const b: Record<string, unknown> = {};
  for (const m of ["select", "insert", "update", "upsert", "delete", "eq", "is", "not", "in", "neq", "order", "limit", "maybeSingle", "single"]) {
    b[m] = (...args: unknown[]) => {
      op.calls.push([m, args]);
      return b;
    };
  }
  b.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: null, count: null, ...respond(op) });
  return b;
}
function fakeSupabase() {
  return {
    from(table: string) {
      const op: Op = { table, calls: [] };
      ops.push(op);
      return builder(op);
    },
    rpc(fn: string, args: unknown) {
      const op: Op = { table: `rpc:${fn}`, calls: [["rpc", [args]]] };
      ops.push(op);
      return builder(op);
    },
  };
}

vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fakeSupabase(), userId: "user-1" }) }));
vi.mock("@/lib/time/server", () => ({ getUserToday: async () => "2027-01-26" }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  },
}));

const actions = await import("./actions");

const call = (op: Op | undefined, m: string) => op?.calls.find(([x]) => x === m)?.[1];
const find = (table: string, m: string) => ops.find((o) => o.table === table && call(o, m));
const rpcArgs = () => call(find("rpc:save_routine", "rpc"), "rpc")?.[0] as Record<string, unknown> | undefined;
const ROUTINE = "33333333-3333-4333-8333-333333333333";
const WORKOUT = "22222222-2222-4222-8222-222222222222";
const FOLDER = "44444444-4444-4444-8444-444444444444";
const SESSION = "11111111-1111-4111-8111-111111111111";
const BENCH = "barbell-bench-press";

async function redirectOf(p: Promise<unknown>): Promise<string | null> {
  try {
    await p;
    return null;
  } catch (e) {
    return (e as { url?: string }).url ?? null;
  }
}
const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};

beforeEach(() => {
  ops.length = 0;
  respond = (op) => (op.table === "rpc:save_routine" ? { data: ROUTINE } : {});
});

describe("saveRoutine", () => {
  it("validates input before touching the database", async () => {
    const r = await actions.saveRoutine({ name: "", exercises: [] });
    expect(r.ok).toBe(false);
    expect(ops).toHaveLength(0);
  });

  it("saves through save_routine with sets cleaned for each exercise type", async () => {
    const r = await actions.saveRoutine({
      name: "Push",
      folderId: FOLDER,
      exercises: [
        { exerciseSlug: BENCH, restSeconds: 120, sets: [{ type: "warmup", weightKg: 40, reps: 10, durationSeconds: 99 }, { type: "normal", repMin: 6, repMax: 10 }] },
        { exerciseSlug: "plank", sets: [{ type: "normal", weightKg: 20, reps: 5, repMin: 8, repMax: 12, durationSeconds: 60 }] },
      ],
    });
    expect(r).toEqual({ ok: true, id: ROUTINE });
    expect(rpcArgs()).toMatchObject({ p_id: null, p_name: "Push", p_notes: null, p_folder_id: FOLDER });
    expect(rpcArgs()?.p_exercises).toEqual([
      { exercise_slug: BENCH, superset_group: null, rest_seconds: 120, notes: "", sets: [{ type: "warmup", weightKg: 40, reps: 10 }, { type: "normal", repMin: 6, repMax: 10 }] },
      { exercise_slug: "plank", superset_group: null, rest_seconds: 90, notes: "", sets: [{ type: "normal", durationSeconds: 60 }] },
    ]);
  });

  it("reports a routine that's gone", async () => {
    respond = (op) => (op.table === "rpc:save_routine" ? { error: { code: "P0002" } } : {});
    const r = await actions.saveRoutine({ id: ROUTINE, name: "Push", exercises: [{ exerciseSlug: BENCH, sets: [{}] }] });
    expect(r).toEqual({ ok: false, error: "That routine no longer exists." });
  });
});

const routineRows = (sets: unknown[] = [{ type: "normal", repMin: 8, repMax: 12 }, { type: "normal", repMin: 8, repMax: 12 }]) => [
  { exercise_slug: BENCH, position: 1, superset_group: null, rest_seconds: 120, notes: "Slow down", sets },
];

describe("startRoutine", () => {
  it("reopens a workout already in progress", async () => {
    respond = (op) => (op.table === "workout_logs" && call(op, "is") ? { data: { id: WORKOUT } } : {});
    expect(await redirectOf(actions.startRoutine(form({ routineId: ROUTINE })))).toBe(`/workout/log/${WORKOUT}`);
    expect(find("workout_logs", "insert")).toBeUndefined();
  });

  it("creates a workout linked to the routine with targets from history and the routine's rest and notes", async () => {
    respond = (op) => {
      if (op.table === "routines") return { data: { id: ROUTINE, name: "Push day", notes: null, folder_id: null } };
      if (op.table === "routine_exercises") return { data: routineRows() };
      if (op.table === "workout_sets" && call(op, "select"))
        return { data: [1, 2].map((n) => ({ workout_log_id: "old", exercise_slug: BENCH, set_number: n, weight_kg: 60, reps: 9, rpe: null, set_type: "normal", target_reps: null })) };
      if (op.table === "workout_logs" && call(op, "in")) return { data: [{ id: "old", performed_on: "2027-01-23", started_at: "2027-01-23T10:00:00Z", is_deload: false }] };
      if (op.table === "workout_logs" && call(op, "insert")) return { data: { id: WORKOUT } };
      return {};
    };
    expect(await redirectOf(actions.startRoutine(form({ routineId: ROUTINE })))).toBe(`/workout/log/${WORKOUT}`);
    expect(call(find("workout_logs", "insert"), "insert")?.[0]).toEqual({ session_id: null, routine_id: ROUTINE, name: "Push day", is_deload: false, performed_on: "2027-01-26" });
    const [rows] = call(find("workout_exercises", "insert"), "insert") as [Record<string, unknown>[]];
    expect(rows[0]).toMatchObject({ workout_log_id: WORKOUT, exercise_slug: BENCH, rest_seconds: 120, notes: "Slow down", target_reason: "add_reps", target_sets: 2 });
    expect((rows[0].targets as { weightKg: number; reps: number }[]).map((t) => [t.weightKg, t.reps])).toEqual([[60, 10], [60, 10]]);
  });

  it("goes back to Workout for a missing routine or a bad id", async () => {
    expect(await redirectOf(actions.startRoutine(form({ routineId: ROUTINE })))).toBe("/workout");
    expect(await redirectOf(actions.startRoutine(form({ routineId: "nope" })))).toBe("/workout");
    expect(find("workout_logs", "insert")).toBeUndefined();
  });
});

const performedResponses = (opts: { routineId: string | null; sets: { set_number: number; set_type: string }[] }) => (op: Op) => {
  if (op.table === "workout_logs") return { data: { id: WORKOUT, name: "Push day", routine_id: opts.routineId, finished_at: "2027-01-26T10:00:00Z" } };
  if (op.table === "workout_exercises") return { data: [{ position: 1, exercise_slug: BENCH, superset_group: null, rest_seconds: 120, notes: "Slow down", rep_min: 8, rep_max: 12 }] };
  if (op.table === "workout_sets") return { data: opts.sets.map((s) => ({ exercise_slug: BENCH, weight_kg: "62.5", reps: 10, duration_seconds: null, distance_m: null, ...s })) };
  if (op.table === "routines") return { data: { id: ROUTINE, name: "Push day", notes: "n", folder_id: FOLDER } };
  if (op.table === "routine_exercises") return { data: routineRows() };
  if (op.table === "rpc:save_routine") return { data: ROUTINE };
  return {};
};

describe("updateRoutineFromWorkout", () => {
  it("does nothing when the structure didn't change", async () => {
    respond = performedResponses({ routineId: ROUTINE, sets: [{ set_number: 1, set_type: "normal" }, { set_number: 2, set_type: "normal" }] });
    expect(await actions.updateRoutineFromWorkout({ workoutId: WORKOUT })).toEqual({ ok: true, id: ROUTINE });
    expect(rpcArgs()).toBeUndefined();
  });

  it("saves the new structure, keeping the routine's name, notes and folder", async () => {
    respond = performedResponses({ routineId: ROUTINE, sets: [1, 2, 3].map((n) => ({ set_number: n, set_type: "normal" })) });
    expect(await actions.updateRoutineFromWorkout({ workoutId: WORKOUT })).toEqual({ ok: true, id: ROUTINE });
    expect(rpcArgs()).toMatchObject({ p_id: ROUTINE, p_name: "Push day", p_notes: "n", p_folder_id: FOLDER });
    expect((rpcArgs()?.p_exercises as { sets: unknown[] }[])[0].sets).toEqual([1, 2, 3].map(() => ({ type: "normal", repMin: 8, repMax: 12 })));
  });

  it("refuses workouts not started from a routine", async () => {
    respond = performedResponses({ routineId: null, sets: [{ set_number: 1, set_type: "normal" }] });
    expect((await actions.updateRoutineFromWorkout({ workoutId: WORKOUT })).ok).toBe(false);
    expect(rpcArgs()).toBeUndefined();
  });
});

describe("saveWorkoutAsRoutine", () => {
  it("keeps values only when asked, and numbers come from the database (not the client)", async () => {
    respond = performedResponses({ routineId: null, sets: [{ set_number: 1, set_type: "warmup" }, { set_number: 2, set_type: "normal" }] });
    expect(await actions.saveWorkoutAsRoutine({ workoutId: WORKOUT, name: "My push", keepValues: true })).toEqual({ ok: true, id: ROUTINE });
    expect(rpcArgs()).toMatchObject({ p_id: null, p_name: "My push", p_folder_id: null });
    expect((rpcArgs()?.p_exercises as { sets: unknown[]; notes: string }[])[0]).toMatchObject({
      notes: "Slow down",
      sets: [{ type: "warmup", weightKg: 62.5, reps: 10 }, { type: "normal", weightKg: 62.5, reps: 10, repMin: 8, repMax: 12 }],
    });
  });
});

describe("copyPlanSession", () => {
  it("copies a lifting session's exercises as a routine", async () => {
    respond = (op) => {
      if (op.table === "program_sessions") return { data: { id: SESSION, name: "Upper A", kind: "lifting" } };
      if (op.table === "program_exercises") return { data: [{ exercise_slug: BENCH, position: 1, sets: 3, rep_min: 6, rep_max: 10, rest_seconds: 150 }] };
      if (op.table === "rpc:save_routine") return { data: ROUTINE };
      return {};
    };
    expect(await actions.copyPlanSession({ sessionId: SESSION })).toEqual({ ok: true, id: ROUTINE });
    expect(rpcArgs()).toMatchObject({ p_name: "Upper A" });
    expect((rpcArgs()?.p_exercises as { sets: unknown[]; rest_seconds: number }[])[0]).toMatchObject({ rest_seconds: 150, sets: [1, 2, 3].map(() => ({ type: "normal", repMin: 6, repMax: 10 })) });
  });
  it("refuses recovery sessions", async () => {
    respond = (op) => (op.table === "program_sessions" ? { data: { id: SESSION, name: "Recovery", kind: "recovery" } } : {});
    expect((await actions.copyPlanSession({ sessionId: SESSION })).ok).toBe(false);
  });
});

describe("folders and ordering", () => {
  it("deleting a folder can keep or delete its routines", async () => {
    await actions.deleteFolder({ id: FOLDER });
    expect(find("routines", "delete")).toBeUndefined();
    expect(call(find("routine_folders", "delete"), "eq")).toEqual(["id", FOLDER]);
    ops.length = 0;
    await actions.deleteFolder({ id: FOLDER, deleteRoutines: true });
    expect(call(find("routines", "delete"), "eq")).toEqual(["folder_id", FOLDER]);
  });

  it("moving a routine up swaps it with its neighbour in the same folder", async () => {
    const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    respond = (op) => {
      if (op.table === "routines" && call(op, "maybeSingle")) return { data: { folder_id: FOLDER } };
      if (op.table === "routines" && call(op, "select")) return { data: [{ id: A, position: 0 }, { id: ROUTINE, position: 1 }] };
      return {};
    };
    expect(await actions.moveRoutine({ id: ROUTINE, direction: "up" })).toEqual({ ok: true });
    const updates = ops.filter((o) => o.table === "routines" && call(o, "update")).map((o) => [call(o, "update")?.[0], call(o, "eq")?.[1]]);
    expect(updates).toEqual([[{ position: 0 }, ROUTINE], [{ position: 1 }, A]]);
  });

  it("duplicates with a (copy) name in the same folder", async () => {
    respond = (op) => {
      if (op.table === "routines") return { data: { id: ROUTINE, name: "Push day", notes: null, folder_id: FOLDER } };
      if (op.table === "routine_exercises") return { data: routineRows() };
      if (op.table === "rpc:save_routine") return { data: "new-id" };
      return {};
    };
    expect(await actions.duplicateRoutine({ id: ROUTINE })).toEqual({ ok: true, id: "new-id" });
    expect(rpcArgs()).toMatchObject({ p_id: null, p_name: "Push day (copy)", p_folder_id: FOLDER });
  });
});
