/** CSV workout import: the rows buildImportRows() makes pass the real checks, triggers and RLS, and undo removes them. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { buildImportPayload, buildImportRows, parseWorkoutCsv, type ImportRows } from "@/lib/workouts/csvImport";
import type { TrackingType } from "@/lib/workouts/tracking";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const BATCH = "8a4e1a2e-3c1b-4f7e-9b44-2a7c5e0f1d23";
const SLUGS: Record<string, string> = {
  "Bench Press (Barbell)": "barbell-bench-press",
  "Lateral Raise (Dumbbell)": "dumbbell-lateral-raise",
  "Triceps Rope Pushdown": "cable-triceps-pushdown",
  Plank: "plank",
  "Zercher Carry Thing": "farmers-carry",
  Running: "outdoor-run",
};

async function insertRows(tx: Transaction, rows: ImportRows) {
  await tx.query(
    `insert into public.workout_logs (id, user_id, name, notes, performed_on, started_at, finished_at, duration_seconds, import_batch)
     select id, user_id, name, notes, performed_on, started_at, finished_at, duration_seconds, import_batch
     from jsonb_populate_recordset(null::public.workout_logs, $1::jsonb)`,
    [JSON.stringify(rows.logs)],
  );
  await tx.query(
    `insert into public.workout_exercises (user_id, workout_log_id, position, exercise_slug, target_sets, superset_group, notes)
     select user_id, workout_log_id, position, exercise_slug, target_sets, superset_group, notes
     from jsonb_populate_recordset(null::public.workout_exercises, $1::jsonb)`,
    [JSON.stringify(rows.exercises)],
  );
  await tx.query(
    `insert into public.workout_sets (user_id, workout_log_id, exercise_slug, position, set_number, set_type, weight_kg, reps, duration_seconds, distance_m, rpe, created_at)
     select user_id, workout_log_id, exercise_slug, position, set_number, set_type, weight_kg, reps, duration_seconds, distance_m, rpe, created_at
     from jsonb_populate_recordset(null::public.workout_sets, $1::jsonb)`,
    [JSON.stringify(rows.sets)],
  );
}

let rows: ImportRows;

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  const types = new Map(
    (await db.query<{ slug: string; tracking_type: string }>("select slug, tracking_type from public.exercises where user_id is null")).rows.map((r) => [r.slug, r.tracking_type as TrackingType]),
  );
  const parsed = parseWorkoutCsv(readFileSync(join(process.cwd(), "src/lib/workouts/__fixtures__/workout-sets.csv"), "utf8"));
  if (!parsed.ok) throw new Error(parsed.error);
  const payload = buildImportPayload(parsed.workouts, (n) => SLUGS[n] ?? null, "Asia/Kolkata");
  rows = buildImportRows(payload.workouts, {
    userId: A,
    batchId: BATCH,
    timeZone: "Asia/Kolkata",
    now: new Date(),
    types,
    existing: new Set(),
    newId: () => crypto.randomUUID(),
  });
});

describe("imported workouts in Postgres", () => {
  it("inserts finished workouts with every kind of set the file has", async () => {
    expect(rows.counts).toMatchObject({ workouts: 2, sets: 8, invalidSets: 0 });
    await as(A, (tx) => insertRows(tx, rows));
    const logs = (await as(A, (tx) => tx.query<{ finished_at: Date | null; import_batch: string }>("select finished_at, import_batch from public.workout_logs"))).rows;
    expect(logs).toHaveLength(2);
    expect(logs.every((l) => l.finished_at !== null && l.import_batch === BATCH)).toBe(true);
    expect((await as(A, (tx) => tx.query("select 1 from public.workout_sets"))).rows).toHaveLength(8);
    const oldest = (await as(A, (tx) => tx.query<{ created_at: Date }>("select min(created_at) as created_at from public.workout_sets"))).rows[0];
    expect(new Date(oldest.created_at).toISOString()).toBe("2024-01-15T13:00:00.000Z");
    // Another account sees none of it and can't attach sets to it.
    expect((await as(B, (tx) => tx.query("select 1 from public.workout_logs"))).rows).toHaveLength(0);
    await expectError(B, "insert into public.workout_sets (workout_log_id, exercise_slug, position, set_number, weight_kg, reps) values ($1, 'barbell-bench-press', 1, 9, 50, 5)", [rows.logs[0].id], /row-level security/);
  });

  it("an imported workout stays finished", async () => {
    await expectError(A, "update public.workout_logs set finished_at = null where id = $1", [rows.logs[0].id], /stays finished/);
  });

  it("undo deletes the batch and its sets", async () => {
    await as(A, (tx) => tx.query("delete from public.workout_logs where user_id = $1 and import_batch = $2", [A, BATCH]));
    expect((await db.query("select 1 from public.workout_logs")).rows).toHaveLength(0);
    expect((await db.query("select 1 from public.workout_sets")).rows).toHaveLength(0);
    expect((await db.query("select 1 from public.workout_exercises")).rows).toHaveLength(0);
  });
});
