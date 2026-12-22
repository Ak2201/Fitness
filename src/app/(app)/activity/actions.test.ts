import { beforeEach, describe, expect, it, vi } from "vitest";

type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let respond: (op: Op) => { data?: unknown; error?: { code: string } | null };

function fakeSupabase() {
  return {
    from(table: string) {
      const op: Op = { table, calls: [] };
      ops.push(op);
      const b: Record<string, unknown> = {};
      for (const m of ["select", "insert", "upsert", "delete", "eq", "order", "limit", "maybeSingle", "gte", "lte", "range"]) {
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
vi.mock("@/lib/time/server", () => ({ getUserToday: async () => "2026-12-01" }));

const actions = await import("./actions");
const call = (op: Op | undefined, m: string) => op?.calls.find(([x]) => x === m)?.[1];
const find = (table: string, m: string) => ops.find((o) => o.table === table && call(o, m));

beforeEach(() => {
  ops.length = 0;
  respond = (op) => (op.table === "body_metrics" && call(op, "maybeSingle") ? { data: { weight_kg: 80 } } : {});
});

describe("addActivity", () => {
  const badminton = { date: "2026-11-30", type: "badminton", intensity: "moderate", durationMin: 60, caloriesOverride: null };

  it("estimates calories on the server from METs and the latest weight", async () => {
    expect(await actions.addActivity({ ...badminton, calories: 1 })).toEqual({ ok: true });
    expect(call(find("activity_logs", "insert"), "insert")?.[0]).toEqual({
      user_id: "user-1",
      performed_on: "2026-11-30",
      type: "badminton",
      intensity: "moderate",
      duration_min: 60,
      met: 7,
      calories: 480,
      calories_estimated: true,
      source: "manual",
    });
  });

  it("uses calories from a device when given", async () => {
    await actions.addActivity({ ...badminton, caloriesOverride: 455 });
    expect(call(find("activity_logs", "insert"), "insert")?.[0]).toMatchObject({ calories: 455, calories_estimated: false });
  });

  it("asks for a weigh-in when there's nothing to estimate from", async () => {
    respond = () => ({});
    expect(await actions.addActivity(badminton)).toMatchObject({ ok: false, error: expect.stringMatching(/weight first/) });
    expect(find("activity_logs", "insert")).toBeUndefined();
  });

  it("validates input", async () => {
    expect(await actions.addActivity({ ...badminton, durationMin: 0 })).toMatchObject({ ok: false, fieldErrors: { durationMin: expect.any(String) } });
    expect(ops).toHaveLength(0);
  });
});

describe("importHealthBatch", () => {
  const batch = {
    dailyEnergy: [{ date: "2026-11-30", activeKcal: 500 }],
    workouts: [
      { externalId: "ah-0123456789abcdef", performedOn: "2026-11-30", startedAt: "2026-11-30T12:30:00.000Z", type: "badminton", name: "Badminton", durationMin: 62.5, calories: 455 },
      { externalId: "ah-fedcba9876543210", performedOn: "2026-11-29", startedAt: "2026-11-29T01:30:00.000Z", type: "walking", name: "Walking", durationMin: 30, calories: null },
    ],
    weighIns: [{ date: "2026-11-30", weightKg: 80.9 }],
  };

  it("skips already-imported workouts, upserts energy, and never overwrites weigh-ins", async () => {
    respond = (op) => {
      if (op.table === "body_metrics" && call(op, "maybeSingle")) return { data: { weight_kg: 80 } };
      if (op.table === "activity_logs") return { data: [{ id: "new-1" }] }; // one was already there
      if (op.table === "body_metrics" && call(op, "upsert")) return { data: [] }; // manual entry exists that day
      return {};
    };
    expect(await actions.importHealthBatch(batch)).toEqual({ ok: true, workoutsAdded: 1, daysOfEnergy: 1, weighInsAdded: 0 });

    const [rows, opts] = call(find("activity_logs", "upsert"), "upsert") as [Record<string, unknown>[], Record<string, unknown>];
    expect(opts).toEqual({ onConflict: "user_id,external_id", ignoreDuplicates: true });
    expect(rows[0]).toMatchObject({ calories: 455, calories_estimated: false, source: "apple_health_import", external_id: "ah-0123456789abcdef" });
    expect(rows[1]).toMatchObject({ calories: 112, calories_estimated: true, met: 3.8 }); // (3.8 − 1) × 80 × 0.5

    expect(call(find("daily_energy", "upsert"), "upsert")?.[1]).toEqual({ onConflict: "user_id,logged_on,source" });
    expect(call(find("body_metrics", "upsert"), "upsert")?.[1]).toEqual({ onConflict: "user_id,measured_on", ignoreDuplicates: true });
  });

  it("leaves out a strength workout at a gym session's time (saved to Health by the watch or the FitPlan Sync Shortcut)", async () => {
    const strength = { externalId: "ah-1111111111111111", performedOn: "2026-11-30", startedAt: "2026-11-30T17:01:00.000Z", type: "strength", name: "Traditional Strength Training", durationMin: 60, calories: 300 };
    const other = { ...strength, externalId: "ah-2222222222222222", startedAt: "2026-11-30T07:00:00.000Z" };
    respond = (op) => {
      if (op.table === "workout_logs") return { data: [{ started_at: "2026-11-30T17:00:00+00:00" }] };
      if (op.table === "activity_logs") return { data: [{ id: "new-1" }] };
      return {};
    };
    expect(await actions.importHealthBatch({ dailyEnergy: [], weighIns: [], workouts: [strength, other, { ...batch.workouts[0] }] })).toMatchObject({ ok: true, workoutsAdded: 1 });
    const lookup = find("workout_logs", "select")!;
    expect(call(lookup, "gte")).toEqual(["started_at", "2026-11-30T06:57:00.000Z"]);
    expect(call(lookup, "lte")).toEqual(["started_at", "2026-11-30T17:04:00.000Z"]);
    const [rows] = call(find("activity_logs", "upsert"), "upsert") as [Record<string, unknown>[]];
    expect(rows.map((r) => r.external_id)).toEqual(["ah-2222222222222222", "ah-0123456789abcdef"]);
  });

  it("without strength workouts, gym sessions aren't looked up", async () => {
    await actions.importHealthBatch(batch);
    expect(find("workout_logs", "select")).toBeUndefined();
  });

  it("rejects a malformed batch without writing", async () => {
    const r = await actions.importHealthBatch({ ...batch, workouts: [{ ...batch.workouts[0], externalId: "x" }] });
    expect(r.ok).toBe(false);
    expect(ops).toHaveLength(0);
  });
});
