import { beforeEach, describe, expect, it, vi } from "vitest";
import { KG_PER_LB } from "@/lib/units";

/** addWarmupSets uses the user's own warm-up steps, plates and bars from profiles.workout_settings (fake Supabase). */
type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let profile: Record<string, unknown> | null = null;
const ROW = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const WORKOUT = "22222222-2222-4222-8222-222222222222";

function respond(op: Op) {
  const has = (m: string) => op.calls.some(([x]) => x === m);
  if (op.table === "workout_exercises" && has("update")) return { data: null };
  if (op.table === "workout_exercises")
    return {
      data: {
        id: ROW,
        workout_log_id: WORKOUT,
        exercise_slug: "barbell-back-squat",
        target_sets: 3,
        targets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: 100, reps: 5 })),
      },
    };
  if (op.table === "workout_logs") return { data: { finished_at: null } };
  if (op.table === "workout_sets") return { count: 0 };
  if (op.table === "profiles") return { data: profile };
  return {};
}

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
vi.mock("next/navigation", () => ({ redirect: () => undefined }));

const { addWarmupSets } = await import("./actions");

beforeEach(() => {
  ops.length = 0;
  profile = null;
});

describe("addWarmupSets with your workout settings", () => {
  it("uses your warm-up steps (server works them out, not the client)", async () => {
    profile = { weight_unit: "kg", distance_unit: "km", workout_settings: { warmupSteps: [{ percent: 50, reps: 5 }, { percent: 0, reps: 12 }] } };
    const r = await addWarmupSets({ id: ROW, workingKg: 100, sets: [{ weightKg: 99, reps: 99 }] });
    expect(r).toEqual({
      ok: true,
      sets: [
        { weightKg: 20, reps: 12 },
        { weightKg: 50, reps: 5 },
      ],
    });
    const update = ops.find((o) => o.table === "workout_exercises" && o.calls.some(([m]) => m === "update"));
    const payload = update?.calls.find(([m]) => m === "update")?.[1][0] as { target_sets: number };
    expect(payload.target_sets).toBe(5);
  });

  it("rounds to your plates and starts from your first bar, in your unit", async () => {
    profile = {
      weight_unit: "lb",
      distance_unit: "mi",
      workout_settings: { plates: { kg: [20], lb: [45, 2.5] }, bars: { kg: [20], lb: [35, 45] } },
    };
    const r = await addWarmupSets({ id: ROW, workingKg: 200 * KG_PER_LB });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.sets.map((s) => Math.round((s.weightKg / KG_PER_LB) * 4) / 4)).toEqual([35, 80, 120, 160]);
  });

  it("falls back to the default steps when nothing is saved", async () => {
    const r = await addWarmupSets({ id: ROW, workingKg: 100 });
    expect(r.ok && r.sets.map((s) => s.reps)).toEqual([10, 8, 5, 3]);
  });
});
