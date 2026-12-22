import { beforeEach, describe, expect, it, vi } from "vitest";

type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let respond: (op: Op) => { data?: unknown; error?: { code: string } | null; count?: number | null };

function fakeSupabase() {
  return {
    from(table: string) {
      const op: Op = { table, calls: [] };
      ops.push(op);
      const b: Record<string, unknown> = {};
      for (const m of ["select", "insert", "update", "upsert", "delete", "eq", "is", "not", "in", "neq", "order", "limit", "maybeSingle", "single"]) {
        b[m] = (...args: unknown[]) => {
          op.calls.push([m, args]);
          return b;
        };
      }
      b.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: null, count: null, ...respond(op) });
      return b;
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

const workout = await import("./actions");
const progress = await import("../progress/actions");

const call = (op: Op | undefined, m: string) => op?.calls.find(([x]) => x === m)?.[1];
const find = (table: string, m: string) => ops.find((o) => o.table === table && call(o, m));
const SESSION = "11111111-1111-4111-8111-111111111111";
const WORKOUT = "22222222-2222-4222-8222-222222222222";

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
  respond = () => ({});
});

describe("startWorkout", () => {
  it("reopens the workout already in progress", async () => {
    respond = (op) => (op.table === "workout_logs" && call(op, "is") ? { data: { id: WORKOUT } } : {});
    expect(await redirectOf(workout.startWorkout(form({ sessionId: SESSION })))).toBe(`/workout/log/${WORKOUT}`);
    expect(find("workout_logs", "insert")).toBeUndefined();
  });

  it("creates a workout named after the session, flagged as deload in a deload week", async () => {
    respond = (op) => {
      if (op.table === "program_sessions") return { data: { id: SESSION, name: "Upper A", kind: "lifting", program_id: "p1" } };
      if (op.table === "workout_programs") return { data: { created_at: "2026-12-01T10:00:00Z", deload_every_weeks: 8 } }; // 26 Jan = week 9
      if (op.table === "workout_logs" && call(op, "insert")) return { data: { id: WORKOUT } };
      return {};
    };
    // Week 9 isn't a deload week for an 8-week cycle…
    expect(await redirectOf(workout.startWorkout(form({ sessionId: SESSION })))).toBe(`/workout/log/${WORKOUT}`);
    expect(call(find("workout_logs", "insert"), "insert")?.[0]).toEqual({
      session_id: SESSION,
      name: "Upper A",
      performed_on: "2027-01-26",
      is_deload: false,
    });
  });

  it("flags deload weeks", async () => {
    respond = (op) => {
      if (op.table === "program_sessions") return { data: { id: SESSION, name: "Upper A", kind: "lifting", program_id: "p1" } };
      if (op.table === "workout_programs") return { data: { created_at: "2026-12-08T10:00:00Z", deload_every_weeks: 8 } }; // 26 Jan = week 8
      if (op.table === "workout_logs" && call(op, "insert")) return { data: { id: WORKOUT } };
      return {};
    };
    await redirectOf(workout.startWorkout(form({ sessionId: SESSION })));
    expect((call(find("workout_logs", "insert"), "insert")?.[0] as { is_deload: boolean }).is_deload).toBe(true);
  });

  it("refuses recovery days and bad ids", async () => {
    respond = (op) => (op.table === "program_sessions" ? { data: { id: SESSION, name: "Active recovery", kind: "recovery", program_id: "p1" } } : {});
    expect(await redirectOf(workout.startWorkout(form({ sessionId: SESSION })))).toBe("/workout");
    expect(await redirectOf(workout.startWorkout(form({ sessionId: "nope" })))).toBe("/workout");
    expect(find("workout_logs", "insert")).toBeUndefined();
  });
});

describe("startWorkout targets", () => {
  it("stores each exercise with server-decided targets from history", async () => {
    respond = (op) => {
      if (op.table === "program_sessions") return { data: { id: SESSION, name: "Upper A", kind: "lifting", program_id: "p1" } };
      if (op.table === "workout_programs") return { data: { created_at: "2027-01-20T10:00:00Z", deload_every_weeks: 8, progression: null } };
      if (op.table === "program_exercises") return { data: [{ exercise_slug: "barbell-bench-press", position: 1, sets: 3, rep_min: 6, rep_max: 10, rest_seconds: 150 }] };
      if (op.table === "workout_sets" && call(op, "select"))
        return { data: [1, 2, 3].map((n) => ({ workout_log_id: "old", exercise_slug: "barbell-bench-press", set_number: n, weight_kg: 10, reps: 8, rpe: null, set_type: "normal", target_reps: null })) };
      if (op.table === "workout_logs" && call(op, "in")) return { data: [{ id: "old", performed_on: "2027-01-23", started_at: "2027-01-23T10:00:00Z", is_deload: false }] };
      if (op.table === "workout_logs" && call(op, "insert")) return { data: { id: WORKOUT } };
      return {};
    };
    expect(await redirectOf(workout.startWorkout(form({ sessionId: SESSION })))).toBe(`/workout/log/${WORKOUT}`);
    const [rows] = call(find("workout_exercises", "insert"), "insert") as [Record<string, unknown>[]];
    expect(rows[0]).toMatchObject({
      workout_log_id: WORKOUT,
      exercise_slug: "barbell-bench-press",
      target_reason: "add_reps",
      targets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: 10, reps: 9 })),
    });
  });
});

describe("editing exercises", () => {
  const WE = "33333333-3333-4333-8333-333333333333";

  it("adds an exercise at the end with targets", async () => {
    respond = (op) => {
      if (op.table === "workout_exercises" && call(op, "insert")) return { data: { id: WE } };
      if (op.table === "workout_exercises") return { data: [{ id: "a", position: 1, exercise_slug: "barbell-bench-press", superset_group: null }] };
      return {};
    };
    expect(await workout.addExercise({ workoutId: WORKOUT, exerciseSlug: "pull-up" })).toEqual({ ok: true, id: WE });
    expect(call(find("workout_exercises", "insert"), "insert")?.[0]).toMatchObject({ position: 2, exercise_slug: "pull-up", target_reason: "first_time", workout_log_id: WORKOUT });
  });

  it("won't add the same exercise twice", async () => {
    respond = (op) => (op.table === "workout_exercises" ? { data: [{ id: "a", position: 1, exercise_slug: "pull-up", superset_group: null }] } : {});
    expect(await workout.addExercise({ workoutId: WORKOUT, exerciseSlug: "pull-up" })).toMatchObject({ ok: false });
    expect(find("workout_exercises", "insert")).toBeUndefined();
  });

  it("won't replace an exercise that already has sets logged", async () => {
    respond = (op) => {
      if (op.table === "workout_exercises") return { data: { id: WE, workout_log_id: WORKOUT, exercise_slug: "barbell-bench-press", position: 1, target_sets: 3, rep_min: 6, rep_max: 10, rest_seconds: 150 } };
      if (op.table === "workout_sets") return { count: 2 };
      return {};
    };
    expect(await workout.replaceExercise({ id: WE, exerciseSlug: "dumbbell-bench-press" })).toMatchObject({ ok: false, error: expect.stringMatching(/logged sets/) });
    expect(find("workout_exercises", "update")).toBeUndefined();
  });

  describe("replacing in a finished workout (editing)", () => {
    const row = { id: WE, workout_log_id: WORKOUT, exercise_slug: "barbell-bench-press", position: 1, target_sets: 3, rep_min: 6, rep_max: 10, rest_seconds: 150 };
    const finished = (op: Op) => {
      if (op.table === "workout_exercises" && call(op, "maybeSingle")) return { data: row };
      if (op.table === "workout_exercises" && call(op, "order")) return { data: [{ id: WE, position: 1, exercise_slug: "barbell-bench-press", superset_group: null }] };
      if (op.table === "workout_sets" && call(op, "select") && !call(op, "in")) return { count: 2 };
      if (op.table === "workout_logs" && call(op, "maybeSingle")) return { data: { finished_at: "2027-01-20T10:00:00Z" } };
      return {};
    };

    it("moves the logged sets to the new exercise when it's measured the same way", async () => {
      respond = finished;
      expect(await workout.replaceExercise({ id: WE, exerciseSlug: "dumbbell-bench-press" })).toEqual({ ok: true });
      const moved = find("workout_sets", "update");
      expect(call(moved, "update")?.[0]).toEqual({ exercise_slug: "dumbbell-bench-press" });
      expect(moved?.calls.filter(([m]) => m === "eq").map(([, a]) => a)).toEqual([
        ["workout_log_id", WORKOUT],
        ["exercise_slug", "barbell-bench-press"],
      ]);
      expect(call(find("workout_exercises", "update"), "update")?.[0]).toMatchObject({ exercise_slug: "dumbbell-bench-press" });
    });

    it("refuses an exercise measured differently (sets would no longer fit)", async () => {
      respond = finished;
      expect(await workout.replaceExercise({ id: WE, exerciseSlug: "plank" })).toMatchObject({ ok: false, error: expect.stringMatching(/measured the same way/) });
      expect(find("workout_sets", "update")).toBeUndefined();
      expect(find("workout_exercises", "update")).toBeUndefined();
    });
  });

  it("removing an exercise also removes its logged sets", async () => {
    respond = (op) => (op.table === "workout_exercises" && call(op, "select") ? { data: { workout_log_id: WORKOUT, exercise_slug: "pull-up" } } : {});
    expect(await workout.removeExercise({ id: WE })).toEqual({ ok: true });
    expect(call(find("workout_sets", "delete"), "eq")).toEqual(["workout_log_id", WORKOUT]);
    expect(find("workout_exercises", "delete")).toBeDefined();
  });

  it("supersets the exercise with the next one", async () => {
    respond = (op) =>
      op.table === "workout_exercises" && call(op, "maybeSingle")
        ? { data: { workout_log_id: WORKOUT } }
        : op.table === "workout_exercises"
          ? { data: [
              { id: WE, position: 1, exercise_slug: "a", superset_group: null },
              { id: "b", position: 2, exercise_slug: "b", superset_group: null },
            ] }
          : {};
    expect(await workout.setSuperset({ id: WE, join: true })).toEqual({ ok: true });
    const upd = find("workout_exercises", "update");
    expect(call(upd, "update")).toEqual([{ superset_group: 1 }]);
    expect(call(upd, "in")).toEqual(["id", [WE, "b"]]);
  });

  it("rest time can be remembered for future workouts", async () => {
    respond = (op) => (op.table === "workout_exercises" ? { data: { exercise_slug: "pull-up" } } : {});
    expect(await workout.setRestTime({ id: WE, restSeconds: 120, remember: true })).toEqual({ ok: true });
    expect(call(find("exercise_prefs", "upsert"), "upsert")?.[0]).toEqual({ user_id: "user-1", exercise_slug: "pull-up", rest_seconds: 120 });
  });

  it("creates a custom exercise owned by you", async () => {
    const r = await workout.createCustomExercise({ name: "Landmine Press", primaryMuscle: "shoulders", equipment: "barbell", mechanic: "compound" });
    expect(r).toMatchObject({ ok: true, id: expect.stringMatching(/^custom-[0-9a-f]{10}$/) });
    expect(call(find("exercises", "insert"), "insert")?.[0]).toMatchObject({ name: "Landmine Press", pattern: "vertical_push", user_id: "user-1" });
    expect(await workout.createCustomExercise({ name: "x", primaryMuscle: "nope", equipment: "barbell", mechanic: "compound" })).toMatchObject({ ok: false });
  });
});

describe("saveSet", () => {
  const set = {
    workoutId: WORKOUT,
    exerciseSlug: "barbell-bench-press",
    position: 1,
    setNumber: 2,
    weightKg: 62.5,
    reps: 8,
    rpe: 8.5,
    setType: "normal",
  };

  it("upserts on (workout, exercise, set number)", async () => {
    respond = () => ({ data: { id: "set-1" } });
    expect(await workout.saveSet(set)).toEqual({ ok: true, id: "set-1" });
    const [row, opts] = call(find("workout_sets", "upsert"), "upsert") as [Record<string, unknown>, Record<string, unknown>];
    expect(row).toMatchObject({ user_id: "user-1", workout_log_id: WORKOUT, set_number: 2, weight_kg: 62.5, reps: 8, rpe: 8.5 });
    expect(opts).toEqual({ onConflict: "workout_log_id,exercise_slug,set_number" });
  });

  it("copies the set's target from the workout's stored targets (never from the client)", async () => {
    respond = (op) => {
      if (op.table === "workout_exercises") return { data: { rep_min: 6, rep_max: 10, targets: [{ setNumber: 2, weightKg: 62.5, reps: 9 }] } };
      return { data: { id: "set-1" } };
    };
    await workout.saveSet({ ...set, targetReps: 1, targetWeightKg: 999 });
    const [row] = call(find("workout_sets", "upsert"), "upsert") as [Record<string, unknown>];
    expect(row).toMatchObject({ set_type: "normal", target_rep_min: 6, target_rep_max: 10, target_weight_kg: 62.5, target_reps: 9 });
  });

  it("warm-ups don't get a target", async () => {
    respond = (op) => (op.table === "workout_exercises" ? { data: { rep_min: 6, rep_max: 10, targets: [{ setNumber: 2, weightKg: 62.5, reps: 9 }] } } : { data: { id: "s" } });
    await workout.saveSet({ ...set, setType: "warmup" });
    const [row] = call(find("workout_sets", "upsert"), "upsert") as [Record<string, unknown>];
    expect(row).toMatchObject({ set_type: "warmup", target_weight_kg: null, target_reps: null });
  });

  it("returns a readable error and writes nothing for bad input", async () => {
    const r = await workout.saveSet({ ...set, reps: -1, rpe: 11 });
    expect(r).toMatchObject({ ok: false, fieldErrors: { reps: expect.any(String), rpe: "RPE is 5–10" } });
    expect(ops).toHaveLength(0);
  });

  it("follows the exercise's tracking type: a plank keeps only its time and target time", async () => {
    respond = (op) =>
      op.table === "workout_exercises"
        ? { data: { rep_min: 10, rep_max: 15, targets: [{ setNumber: 2, weightKg: null, reps: null, durationSeconds: 45 }] } }
        : { data: { id: "s" } };
    await workout.saveSet({ ...set, exerciseSlug: "plank", weightKg: 20, reps: 5, durationSeconds: 50 });
    const [row] = call(find("workout_sets", "upsert"), "upsert") as [Record<string, unknown>];
    expect(row).toMatchObject({ weight_kg: null, reps: null, duration_seconds: 50, distance_m: null, target_reps: null, target_duration_seconds: 45 });
  });

  it("a run saves distance (metres) and time", async () => {
    respond = () => ({ data: { id: "s" } });
    await workout.saveSet({ ...set, exerciseSlug: "treadmill-run", weightKg: null, reps: null, durationSeconds: 1500, distanceM: 5000 });
    const [row] = call(find("workout_sets", "upsert"), "upsert") as [Record<string, unknown>];
    expect(row).toMatchObject({ weight_kg: null, reps: null, duration_seconds: 1500, distance_m: 5000 });
  });

  it("refuses values missing for the type, without writing", async () => {
    const r = await workout.saveSet({ ...set, exerciseSlug: "plank", weightKg: null, reps: 30 });
    expect(r).toMatchObject({ ok: false, fieldErrors: { durationSeconds: "Enter a time" } });
    expect(find("workout_sets", "upsert")).toBeUndefined();
  });

  it("replays a set queued before time and distance existed (bodyweight with 0 kg)", async () => {
    respond = () => ({ data: { id: "s" } });
    const old = { workoutId: WORKOUT, exerciseSlug: "push-up", position: 1, setNumber: 1, weightKg: 0, reps: 15, rpe: null, setType: "normal" };
    expect(await workout.saveSet(old)).toEqual({ ok: true, id: "s" });
    const [row] = call(find("workout_sets", "upsert"), "upsert") as [Record<string, unknown>];
    expect(row).toMatchObject({ weight_kg: null, reps: 15, duration_seconds: null });
  });
});

describe("createCustomExercise", () => {
  it("stores how the exercise is measured", async () => {
    respond = () => ({});
    expect(await workout.createCustomExercise({ name: "Sled Push", primaryMuscle: "quads", equipment: "machine", mechanic: "compound", trackingType: "weight_distance" })).toMatchObject({ ok: true });
    expect(call(find("exercises", "insert"), "insert")?.[0]).toMatchObject({ name: "Sled Push", tracking_type: "weight_distance", user_id: "user-1" });
  });
});

describe("finishWorkout", () => {
  it("won't finish an empty workout", async () => {
    respond = () => ({ count: 0 });
    expect(await workout.finishWorkout({ workoutId: WORKOUT })).toMatchObject({ ok: false, error: expect.stringMatching(/at least one set/) });
    expect(find("workout_logs", "update")).toBeUndefined();
  });

  it("sets finished_at and notes, then goes to the summary", async () => {
    const started = new Date(Date.now() - 3600_000).toISOString();
    respond = (op) => (op.table === "workout_sets" ? { count: 5 } : op.table === "workout_logs" && call(op, "select") ? { data: { started_at: started } } : {});
    expect(await redirectOf(workout.finishWorkout({ workoutId: WORKOUT, notes: " felt strong " }))).toBe(`/workout/history/${WORKOUT}?done=1`);
    const update = call(find("workout_logs", "update"), "update")?.[0] as { finished_at: string; notes: string; duration_seconds: number };
    expect(update.notes).toBe("felt strong");
    expect(Date.parse(update.finished_at)).not.toBeNaN();
    expect(update.duration_seconds).toBeGreaterThanOrEqual(3599);
    expect(update.duration_seconds).toBeLessThan(3700);
    expect(update).not.toHaveProperty("place");
  });

  it("saves where you trained, trimmed (Phase 16)", async () => {
    const started = new Date(Date.now() - 600_000).toISOString();
    respond = (op) => (op.table === "workout_sets" ? { count: 2 } : op.table === "workout_logs" && call(op, "select") ? { data: { started_at: started } } : {});
    await redirectOf(workout.finishWorkout({ workoutId: WORKOUT, place: "  Home gym " }));
    expect((call(find("workout_logs", "update"), "update")?.[0] as { place: string }).place).toBe("Home gym");
  });

  it("clears a pending rest-over push (Phase 16)", async () => {
    const started = new Date(Date.now() - 3600_000).toISOString();
    respond = (op) => (op.table === "workout_sets" ? { count: 5 } : op.table === "workout_logs" && call(op, "select") ? { data: { started_at: started } } : {});
    await redirectOf(workout.finishWorkout({ workoutId: WORKOUT }));
    expect(call(find("rest_alerts", "delete"), "eq")).toEqual(["user_id", "user-1"]);
  });
});

describe("saveWeighIn", () => {
  it("upserts one weigh-in per day", async () => {
    expect(await progress.saveWeighIn({ date: "2027-01-26", weightKg: 78.6, bodyFatPct: null })).toEqual({ ok: true });
    const [row, opts] = call(find("body_metrics", "upsert"), "upsert") as [Record<string, unknown>, Record<string, unknown>];
    expect(row).toEqual({ user_id: "user-1", measured_on: "2027-01-26", weight_kg: 78.6, body_fat_pct: null });
    expect(opts).toEqual({ onConflict: "user_id,measured_on" });
  });

  it("rejects out-of-range values without writing", async () => {
    const r = await progress.saveWeighIn({ date: "2027-02-10", weightKg: 10, bodyFatPct: null });
    expect(r).toMatchObject({ ok: false, fieldErrors: { date: expect.any(String), weightKg: expect.any(String) } });
    expect(ops).toHaveLength(0);
  });
});

describe("reorderExercises", () => {
  const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const list = [
    { id: A, position: 1, exercise_slug: "a", superset_group: null },
    { id: B, position: 2, exercise_slug: "b", superset_group: null },
    { id: C, position: 3, exercise_slug: "c", superset_group: null },
  ];

  it("renumbers positions 1..n in the new order, writing only rows that moved", async () => {
    respond = (op) => (op.table === "workout_exercises" && call(op, "select") ? { data: list } : {});
    expect(await workout.reorderExercises({ workoutId: WORKOUT, ids: [C, A, B] })).toEqual({ ok: true });
    const updates = ops.filter((o) => o.table === "workout_exercises" && call(o, "update")).map((o) => [call(o, "update")?.[0], call(o, "eq")?.[1]]);
    expect(updates).toEqual([
      [{ position: 1 }, C],
      [{ position: 2 }, A],
      [{ position: 3 }, B],
    ]);
  });

  it("refuses an order that doesn't match the workout's exercises", async () => {
    respond = (op) => (op.table === "workout_exercises" && call(op, "select") ? { data: list } : {});
    const r = await workout.reorderExercises({ workoutId: WORKOUT, ids: [A, B] });
    expect(r.ok).toBe(false);
    expect(ops.some((o) => call(o, "update"))).toBe(false);
    expect((await workout.reorderExercises({ workoutId: WORKOUT, ids: ["nope"] })).ok).toBe(false);
  });
});

describe("addWarmupSets", () => {
  const ROW = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const base = (over: { finished?: string | null; count?: number; slug?: string; targetSets?: number } = {}) => (op: Op) => {
    if (op.table === "workout_exercises" && call(op, "select"))
      return {
        data: {
          id: ROW,
          workout_log_id: WORKOUT,
          exercise_slug: over.slug ?? "barbell-back-squat",
          target_sets: over.targetSets ?? 3,
          targets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: 100, reps: 5 })),
        },
      };
    if (op.table === "workout_logs") return { data: { finished_at: over.finished ?? null } };
    if (op.table === "workout_sets") return { count: over.count ?? 0 };
    return {};
  };

  it("works out warm-ups on the server and moves the planned sets down", async () => {
    respond = base();
    const r = await workout.addWarmupSets({ id: ROW, workingKg: 100 });
    expect(r).toEqual({
      ok: true,
      sets: [
        { weightKg: 20, reps: 10 },
        { weightKg: 40, reps: 8 },
        { weightKg: 60, reps: 5 },
        { weightKg: 80, reps: 3 },
      ],
    });
    const update = call(find("workout_exercises", "update"), "update")?.[0] as { target_sets: number; targets: { setNumber: number; setType?: string }[] };
    expect(update.target_sets).toBe(7);
    expect(update.targets.map((t) => [t.setNumber, t.setType ?? "normal"])).toEqual([
      [1, "warmup"],
      [2, "warmup"],
      [3, "warmup"],
      [4, "warmup"],
      [5, "normal"],
      [6, "normal"],
      [7, "normal"],
    ]);
  });

  it("refuses once a set is logged, after the workout ended, for non-weight exercises, and for bad input", async () => {
    respond = base({ count: 1 });
    expect((await workout.addWarmupSets({ id: ROW, workingKg: 100 })).ok).toBe(false);
    respond = base({ finished: "2026-12-01T10:00:00Z" });
    expect((await workout.addWarmupSets({ id: ROW, workingKg: 100 })).ok).toBe(false);
    respond = base({ slug: "plank" });
    expect((await workout.addWarmupSets({ id: ROW, workingKg: 100 })).ok).toBe(false);
    respond = base({ targetSets: 18 });
    expect((await workout.addWarmupSets({ id: ROW, workingKg: 100 })).ok).toBe(false);
    respond = base();
    expect((await workout.addWarmupSets({ id: ROW, workingKg: -5 })).ok).toBe(false);
    expect(ops.some((o) => o.table === "workout_exercises" && call(o, "update"))).toBe(false);
  });
});
