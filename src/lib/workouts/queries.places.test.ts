import { describe, expect, it } from "vitest";
import { PLACE_PAGE_SIZE } from "./placeHistory";
import { getWorkoutPlaces, getWorkoutsAtPlace } from "./queries";

type Row = Record<string, unknown>;

/** In-memory stand-in for the Supabase builder: filters, multi-column order, range (capped at 1,000 rows like Supabase). */
function fakeClient(tables: Record<string, Row[]>) {
  const calls: { table: string; ops: string[] }[] = [];
  const client = {
    from(table: string) {
      let rows = [...(tables[table] ?? [])];
      const sorts: [string, number][] = [];
      const call = { table, ops: [] as string[] };
      calls.push(call);
      const sorted = () =>
        [...rows].sort((a, z) => {
          for (const [col, dir] of sorts) {
            const x = String(a[col]);
            const y = String(z[col]);
            if (x !== y) return x < y ? -dir : dir;
          }
          return 0;
        });
      const b = {
        select: (cols: string) => (call.ops.push(`select:${cols}`), b),
        in: (col: string, vals: unknown[]) => ((rows = rows.filter((r) => vals.includes(r[col]))), call.ops.push(`in:${col}`), b),
        eq: (col: string, v: unknown) => ((rows = rows.filter((r) => r[col] === v)), call.ops.push(`eq:${col}=${String(v)}`), b),
        not: (col: string, op: string, v: unknown) => (
          (rows = rows.filter((r) => r[col] !== null && r[col] !== undefined)),
          call.ops.push(`not:${col}:${op}:${v}`),
          b
        ),
        order: (col: string, o?: { ascending?: boolean }) => (sorts.push([col, o?.ascending === false ? -1 : 1]), call.ops.push(`order:${col}`), b),
        range: (from: number, to: number) => {
          call.ops.push(`range:${from}-${to}`);
          rows = sorted().slice(from, Math.min(to + 1, from + 1000));
          sorts.length = 0;
          return b;
        },
        then: (resolve: (v: { data: Row[]; error: null }) => unknown) => resolve({ data: sorts.length ? sorted() : rows, error: null }),
      };
      return b;
    },
  };
  return { client: client as never, calls };
}

const pad = (n: number) => String(n).padStart(4, "0");
const log = (n: number, place: string | null, finished = true): Row => ({
  id: `w-${pad(n)}`,
  name: `Workout ${n}`,
  performed_on: `2026-${String((n % 12) + 1).padStart(2, "0")}-10`,
  started_at: `2026-01-01T00:00:00Z+${pad(n)}`, // sorts by n
  finished_at: finished ? "2026-01-01T01:00:00Z" : null,
  duration_seconds: 3600,
  place,
});

describe("getWorkoutPlaces", () => {
  it("lists each exact place once, newest first, from finished workouts only", async () => {
    const { client, calls } = fakeClient({
      workout_logs: [log(1, "Park"), log(2, "Home gym"), log(3, null), log(4, "home gym"), log(5, "Hotel", false), log(6, "Park")],
    });
    expect(await getWorkoutPlaces(client)).toEqual(["Park", "home gym", "Home gym"]);
    expect(calls[0].ops).toContain("not:finished_at:is:null");
    expect(calls[0].ops).toContain("select:place");
  });

  it("reads past Supabase's 1,000-row cap", async () => {
    const rows = Array.from({ length: 1500 }, (_, i) => log(i, i === 3 ? "Old gym" : "Home gym"));
    const { client, calls } = fakeClient({ workout_logs: rows });
    expect(await getWorkoutPlaces(client)).toEqual(["Home gym", "Old gym"]);
    expect(calls.map((c) => c.ops.find((o) => o.startsWith("range")))).toEqual(["range:0-999", "range:1000-1999"]);
  });
});

describe("getWorkoutsAtPlace", () => {
  const set = (workout: string, kg: number, reps: number, position = 1): Row => ({
    id: `${workout}-${position}-${kg}`,
    workout_log_id: workout,
    exercise_slug: "barbell-bench-press",
    weight_kg: kg,
    reps,
    duration_seconds: null,
    distance_m: null,
    set_type: "normal",
    position,
    set_number: 1,
  });

  it("returns finished workouts at exactly that place, newest first, with their totals", async () => {
    const { client, calls } = fakeClient({
      workout_logs: [log(1, "Home gym"), log(2, "Park"), log(3, "home gym"), log(4, "Home gym", false), log(5, "Home gym")],
      workout_sets: [set("w-0001", 100, 5), set("w-0005", 60, 10), set("w-0002", 80, 5)],
    });
    const page = await getWorkoutsAtPlace(client, "  Home gym ");
    expect(page.hasMore).toBe(false);
    expect(page.items.map((i) => i.id)).toEqual(["w-0005", "w-0001"]);
    expect(page.items[0]).toMatchObject({
      name: "Workout 5",
      volumeKg: 600,
      setsDone: 1,
      place: "Home gym",
      durationSeconds: 3600,
      exercises: ["Barbell Bench Press"],
    });
    expect(page.items[1].volumeKg).toBe(500);
    expect(calls[0].ops).toEqual(expect.arrayContaining(["eq:place=Home gym", "not:finished_at:is:null", `range:0-${PLACE_PAGE_SIZE}`]));
  });

  it("pages 30 at a time with hasMore", async () => {
    const rows = Array.from({ length: 65 }, (_, i) => log(i, "Gym"));
    const first = await getWorkoutsAtPlace(fakeClient({ workout_logs: rows, workout_sets: [] }).client, "Gym", 0);
    expect(first.items).toHaveLength(30);
    expect(first.hasMore).toBe(true);
    expect(first.items[0].id).toBe("w-0064");
    const third = await getWorkoutsAtPlace(fakeClient({ workout_logs: rows, workout_sets: [] }).client, "Gym", 60);
    expect(third.items.map((i) => i.id)).toEqual(["w-0004", "w-0003", "w-0002", "w-0001", "w-0000"]);
    expect(third.hasMore).toBe(false);
  });

  it("reads every set even past 1,000 rows", async () => {
    const sets = Array.from({ length: 1200 }, (_, i) => set("w-0001", 10, 1, i));
    const { client, calls } = fakeClient({ workout_logs: [log(1, "Gym")], workout_sets: sets });
    const page = await getWorkoutsAtPlace(client, "Gym");
    expect(page.items[0].setsDone).toBe(1200);
    expect(calls.filter((c) => c.table === "workout_sets")).toHaveLength(2);
  });

  it("asks nothing for a blank place", async () => {
    const { client, calls } = fakeClient({ workout_logs: [log(1, "Gym")] });
    expect(await getWorkoutsAtPlace(client, "  ")).toEqual({ items: [], hasMore: false });
    expect(calls).toHaveLength(0);
  });
});
