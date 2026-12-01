/** Phase 9 stage 1 in embedded Postgres: profile units, exercise tracking types and per-type set values. */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { EXERCISES } from "@/lib/training/library";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
let workoutA = "";
let setNo = 0;

const INSERT = `insert into public.workout_sets (workout_log_id, exercise_slug, position, set_number, weight_kg, reps, duration_seconds, distance_m)
  values ($1, $2, 1, $3, $4, $5, $6, $7) returning id`;
const insertSet = (slug: string, weight: number | null, reps: number | null, duration: number | null = null, distance: number | null = null) =>
  as(A, (tx) => tx.query<{ id: string }>(INSERT, [workoutA, slug, ++setNo, weight, reps, duration, distance]));
const failSet = (slug: string, weight: number | null, reps: number | null, duration: number | null = null, distance: number | null = null, match?: RegExp) =>
  expectError(A, INSERT, [workoutA, slug, ++setNo, weight, reps, duration, distance], match);

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  workoutA = (
    await as(A, (tx) => tx.query<{ id: string }>("insert into public.workout_logs (name, performed_on) values ('Mixed', '2026-12-09') returning id"))
  ).rows[0].id;
});

describe("profile units", () => {
  it("default to kg and km", async () => {
    const { rows } = await as(A, (tx) => tx.query("select weight_unit, distance_unit from public.profiles where id = $1", [A]));
    expect(rows).toEqual([{ weight_unit: "kg", distance_unit: "km" }]);
  });

  it("can be changed by the owner, only to known units", async () => {
    await as(A, (tx) => tx.query("update public.profiles set weight_unit = 'lb', distance_unit = 'mi' where id = $1", [A]));
    const { rows } = await db.query("select weight_unit, distance_unit from public.profiles where id = $1", [A]);
    expect(rows).toEqual([{ weight_unit: "lb", distance_unit: "mi" }]);
    await expectError(A, "update public.profiles set weight_unit = 'stone' where id = $1", [A], /check constraint/);
    await expectError(A, "update public.profiles set distance_unit = 'yd' where id = $1", [A], /check constraint/);
  });

  it("another user can't read or change them", async () => {
    const r = await as(B, async (tx) => [
      (await tx.query("select weight_unit from public.profiles where id = $1", [A])).rows.length,
      (await tx.query("update public.profiles set weight_unit = 'kg' where id = $1 returning id", [A])).rows.length,
    ]);
    expect(r).toEqual([0, 0]);
  });
});

describe("exercise tracking types", () => {
  it("every library exercise has the type from src/data/exercises.json", async () => {
    const { rows } = await as(A, (tx) => tx.query<{ slug: string; tracking_type: string }>("select slug, tracking_type from public.exercises where user_id is null"));
    const bySlug = new Map(rows.map((r) => [r.slug, r.tracking_type]));
    for (const e of EXERCISES) expect(bySlug.get(e.slug), e.slug).toBe(e.trackingType);
    expect(bySlug.get("plank")).toBe("duration");
    expect(bySlug.get("treadmill-run")).toBe("distance_duration");
    expect(bySlug.get("assisted-pull-up")).toBe("assisted_bodyweight");
  });

  it("custom exercises pick a known type", async () => {
    await as(A, (tx) =>
      tx.query(
        `insert into public.exercises (slug, name, primary_muscle, equipment, pattern, mechanic, level, user_id, tracking_type)
         values ('custom-sled', 'Sled Push', 'quads', 'machine', 'squat', 'compound', 'beginner', $1, 'weight_distance')`,
        [A],
      ),
    );
    await expectError(
      A,
      `insert into public.exercises (slug, name, primary_muscle, equipment, pattern, mechanic, level, user_id, tracking_type)
       values ('custom-odd', 'Odd', 'quads', 'machine', 'squat', 'compound', 'beginner', $1, 'laps')`,
      [A],
      /check constraint/,
    );
  });
});

describe("set values per tracking type", () => {
  it("accepts the values each type needs", async () => {
    await insertSet("barbell-bench-press", 80, 8);
    await insertSet("push-up", null, 15);
    await insertSet("weighted-dip", 10, 8);
    await insertSet("assisted-pull-up", 25, 8);
    await insertSet("plank", null, null, 60);
    await insertSet("treadmill-run", null, null, 1500, 5000);
    await insertSet("treadmill-run", null, null, 1200, null); // time only
    await insertSet("farmers-carry", 40, null, null, 50);
    await insertSet("custom-sled", 60, null, null, 20);
  });

  it.each([
    ["weight and reps without a weight", "barbell-bench-press", null, 8, null, null],
    ["weight and reps without reps", "barbell-bench-press", 80, null, null, null],
    ["reps only without reps", "push-up", null, null, 30, null],
    ["a timed hold without a time", "plank", null, 30, null, null],
    ["a run with neither distance nor time", "treadmill-run", null, 5, null, null],
    ["a carry without a distance", "farmers-carry", 40, 10, null, null],
  ])("rejects %s", async (_label, slug, w, r, d, m) => {
    await failSet(slug as string, w as number | null, r as number | null, d as number | null, m as number | null, /tracking type|check constraint/);
  });

  it("rejects out-of-range time and distance, and sets with nothing measured", async () => {
    await failSet("plank", null, null, -1, null, /check constraint/);
    await failSet("plank", null, null, 86401, null, /check constraint/);
    await failSet("treadmill-run", null, null, null, -5, /check constraint/);
    await failSet("treadmill-run", null, null, null, 1000001, /check constraint/);
    await failSet("plank", null, null, null, null, /check constraint|tracking type/);
  });

  it("older rows logged before a type was set stay valid when other columns change", async () => {
    // An old plank set logged as reps (written directly, as it would have been before this migration).
    await db.exec("set session_replication_role = replica");
    const { rows } = await db.query<{ id: string }>(
      "insert into public.workout_sets (user_id, workout_log_id, exercise_slug, position, set_number, weight_kg, reps) values ($1, $2, 'plank', 1, 19, 0, 30) returning id",
      [A, workoutA],
    );
    await db.exec("set session_replication_role = origin");
    const updated = await as(A, (tx) => tx.query("update public.workout_sets set set_type = 'failure' where id = $1 returning id", [rows[0].id]));
    expect(updated.rows).toHaveLength(1);
    // Changing its values must follow the type now.
    await expectError(A, "update public.workout_sets set reps = 40 where id = $1", [rows[0].id], /tracking type/);
  });

  it("another user can't see sets of any type", async () => {
    const { rows } = await as(B, (tx) => tx.query("select 1 from public.workout_sets where duration_seconds is not null or distance_m is not null"));
    expect(rows).toEqual([]);
  });
});
