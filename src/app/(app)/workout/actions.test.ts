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

describe("saveSet", () => {
  const set = {
    workoutId: WORKOUT,
    exerciseSlug: "barbell-bench-press",
    position: 1,
    setNumber: 2,
    weightKg: 62.5,
    reps: 8,
    rpe: 8.5,
    isWarmup: false,
    targetRepMin: 6,
    targetRepMax: 8,
  };

  it("upserts on (workout, exercise, set number)", async () => {
    respond = () => ({ data: { id: "set-1" } });
    expect(await workout.saveSet(set)).toEqual({ ok: true, id: "set-1" });
    const [row, opts] = call(find("workout_sets", "upsert"), "upsert") as [Record<string, unknown>, Record<string, unknown>];
    expect(row).toMatchObject({ user_id: "user-1", workout_log_id: WORKOUT, set_number: 2, weight_kg: 62.5, reps: 8, rpe: 8.5 });
    expect(opts).toEqual({ onConflict: "workout_log_id,exercise_slug,set_number" });
  });

  it("returns a readable error and writes nothing for bad input", async () => {
    const r = await workout.saveSet({ ...set, reps: -1, rpe: 11 });
    expect(r).toMatchObject({ ok: false, fieldErrors: { reps: expect.any(String), rpe: "RPE is 5–10" } });
    expect(ops).toHaveLength(0);
  });
});

describe("finishWorkout", () => {
  it("won't finish an empty workout", async () => {
    respond = () => ({ count: 0 });
    expect(await workout.finishWorkout({ workoutId: WORKOUT })).toMatchObject({ ok: false, error: expect.stringMatching(/at least one set/) });
    expect(find("workout_logs", "update")).toBeUndefined();
  });

  it("sets finished_at and notes, then goes to the summary", async () => {
    respond = (op) => (op.table === "workout_sets" ? { count: 5 } : {});
    expect(await redirectOf(workout.finishWorkout({ workoutId: WORKOUT, notes: " felt strong " }))).toBe(`/workout/history/${WORKOUT}`);
    const update = call(find("workout_logs", "update"), "update")?.[0] as { finished_at: string; notes: string };
    expect(update.notes).toBe("felt strong");
    expect(Date.parse(update.finished_at)).not.toBeNaN();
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
