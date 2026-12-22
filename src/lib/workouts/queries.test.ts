import { describe, expect, it } from "vitest";
import { getExerciseHistory, getExercisePrefs } from "./queries";

type Row = Record<string, unknown>;

/** A tiny in-memory stand-in for the Supabase query builder (only what these queries use). */
function fakeClient(tables: Record<string, Row[]>) {
  const calls: { table: string; filters: string[] }[] = [];
  const client = {
    from(table: string) {
      let rows = [...(tables[table] ?? [])];
      const call = { table, filters: [] as string[] };
      calls.push(call);
      const b = {
        select: () => b,
        in: (col: string, vals: unknown[]) => ((rows = rows.filter((r) => vals.includes(r[col]))), call.filters.push(`in:${col}`), b),
        eq: (col: string, v: unknown) => ((rows = rows.filter((r) => r[col] === v)), call.filters.push(`eq:${col}`), b),
        neq: (col: string, v: unknown) => ((rows = rows.filter((r) => r[col] !== v)), b),
        lt: (col: string, v: string) => ((rows = rows.filter((r) => String(r[col]) < v)), b),
        not: (col: string, _op: string, _v: null) => ((rows = rows.filter((r) => r[col] !== null && r[col] !== undefined)), b),
        order: (col: string, o?: { ascending?: boolean }) => {
          const dir = o?.ascending === false ? -1 : 1;
          rows.sort((a, z) => (String(a[col]) < String(z[col]) ? -dir : String(a[col]) > String(z[col]) ? dir : 0));
          return b;
        },
        limit: (n: number) => ((rows = rows.slice(0, n)), b),
        then: (resolve: (v: { data: Row[]; error: null }) => unknown) => resolve({ data: rows, error: null }),
      };
      return b;
    },
  };
  return { client: client as never, calls };
}

const R = "routine-1";
const workouts: Row[] = [
  { id: "w-old-routine", routine_id: R, performed_on: "2026-11-20", started_at: "2026-11-20T10:00:00Z", finished_at: "x", is_deload: false },
  { id: "w-routine", routine_id: R, performed_on: "2026-12-01", started_at: "2026-12-01T10:00:00Z", finished_at: "x", is_deload: false },
  { id: "w-other", routine_id: null, performed_on: "2026-12-05", started_at: "2026-12-05T10:00:00Z", finished_at: "x", is_deload: false },
  { id: "w-now", routine_id: R, performed_on: "2026-12-10", started_at: "2026-12-10T10:00:00Z", finished_at: null, is_deload: false },
];
const set = (workout: string, kg: number, reps: number, created: string): Row => ({
  workout_log_id: workout,
  exercise_slug: "barbell-bench-press",
  set_number: 1,
  weight_kg: kg,
  reps,
  duration_seconds: null,
  distance_m: null,
  rpe: null,
  set_type: "normal",
  target_reps: null,
  created_at: created,
});
const sets: Row[] = [
  set("w-old-routine", 50, 8, "2026-11-20T10:10:00Z"),
  set("w-routine", 55, 8, "2026-12-01T10:10:00Z"),
  set("w-other", 80, 5, "2026-12-05T10:10:00Z"),
  set("w-now", 60, 8, "2026-12-10T10:10:00Z"),
];

describe("getExerciseHistory", () => {
  it("by default takes Previous from the last finished workout anywhere", async () => {
    const { client } = fakeClient({ workout_logs: workouts, workout_sets: sets });
    const { history, bests } = await getExerciseHistory(client, ["barbell-bench-press"], "w-now");
    expect(history.get("barbell-bench-press")!.map((s) => s.date)).toEqual(["2026-12-05", "2026-12-01", "2026-11-20"]);
    expect(bests.get("barbell-bench-press")!.heaviestKg).toBe(80);
  });

  it("with a routine, Previous comes only from that routine's finished workouts; bests stay all-time", async () => {
    const { client, calls } = fakeClient({ workout_logs: workouts, workout_sets: sets });
    const { history, bests } = await getExerciseHistory(client, ["barbell-bench-press"], "w-now", 4, undefined, { routineId: R });
    const h = history.get("barbell-bench-press")!;
    expect(h.map((s) => s.date)).toEqual(["2026-12-01", "2026-11-20"]);
    expect(h[0].sets[0]).toMatchObject({ weightKg: 55, reps: 8 });
    expect(bests.get("barbell-bench-press")!.heaviestKg).toBe(80);
    expect(calls.some((c) => c.table === "workout_logs" && c.filters.includes("eq:routine_id"))).toBe(true);
  });

  it("a routine never done before gives no Previous for its exercises", async () => {
    const { client } = fakeClient({ workout_logs: workouts, workout_sets: sets });
    const { history } = await getExerciseHistory(client, ["barbell-bench-press"], "w-now", 4, undefined, { routineId: "other-routine" });
    expect(history.get("barbell-bench-press")).toEqual([]);
  });
});

describe("getExercisePrefs", () => {
  it("includes the remembered warm-up rest and pinned note", async () => {
    const { client } = fakeClient({
      exercise_prefs: [{ exercise_slug: "barbell-bench-press", rest_seconds: 120, increment_kg: "2.5", note: "Grip 2", warmup_rest_seconds: 45 }],
    });
    const prefs = await getExercisePrefs(client, ["barbell-bench-press"]);
    expect(prefs.get("barbell-bench-press")).toEqual({ restSeconds: 120, incrementKg: 2.5, note: "Grip 2", warmupRestSeconds: 45 });
  });
});
