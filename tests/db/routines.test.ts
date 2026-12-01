/** Phase 9 routines in embedded Postgres: owner-only folders/routines/exercises, save_routine, workout link. */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SETS = JSON.stringify([{ type: "warmup" }, { type: "normal", repMin: 8, repMax: 12 }]);
const EX = (slug: string, extra: Record<string, unknown> = {}) => ({ exercise_slug: slug, superset_group: null, rest_seconds: 120, notes: "", sets: JSON.parse(SETS), ...extra });
let folderA = "";
let routineA = "";

const save = (user: string, id: string | null, name: string, folder: string | null, exercises: unknown[]) =>
  as(user, (tx) =>
    tx.query<{ id: string }>("select public.save_routine($1, $2, $3, $4, $5::jsonb) as id", [id, name, null, folder, JSON.stringify(exercises)]),
  ).then((r) => r.rows[0].id);

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  folderA = (await as(A, (tx) => tx.query<{ id: string }>("insert into public.routine_folders (name) values ('Push pull legs') returning id"))).rows[0].id;
  routineA = await save(A, null, "Push", folderA, [EX("barbell-bench-press"), EX("plank", { sets: [{ type: "normal", durationSeconds: 60 }] })]);
});

describe("routines", () => {
  it("save_routine creates the routine with its exercises in order", async () => {
    const rows = await as(A, (tx) =>
      tx.query<{ exercise_slug: string; position: number; rest_seconds: number; notes: string | null }>(
        "select exercise_slug, position, rest_seconds, notes from public.routine_exercises where routine_id = $1 order by position",
        [routineA],
      ),
    );
    expect(rows.rows).toEqual([
      { exercise_slug: "barbell-bench-press", position: 1, rest_seconds: 120, notes: null },
      { exercise_slug: "plank", position: 2, rest_seconds: 120, notes: null },
    ]);
    const r = await as(A, (tx) => tx.query<{ folder_id: string; name: string }>("select folder_id, name from public.routines where id = $1", [routineA]));
    expect(r.rows[0]).toEqual({ folder_id: folderA, name: "Push" });
  });

  it("save_routine replaces the exercise list atomically", async () => {
    const id = await save(A, null, "Temp", null, [EX("barbell-bench-press")]);
    await save(A, id, "Temp 2", null, [EX("barbell-back-squat"), EX("barbell-bench-press")]);
    const rows = await as(A, (tx) => tx.query<{ exercise_slug: string }>("select exercise_slug from public.routine_exercises where routine_id = $1 order by position", [id]));
    expect(rows.rows.map((r) => r.exercise_slug)).toEqual(["barbell-back-squat", "barbell-bench-press"]);
    // A bad exercise list leaves the routine as it was.
    await expectError(A, "select public.save_routine($1, 'Temp 3', null, null, $2::jsonb)", [id, JSON.stringify([EX("barbell-back-squat"), EX("barbell-back-squat")])], /duplicate key/);
    const after = await as(A, (tx) => tx.query<{ name: string }>("select name from public.routines where id = $1", [id]));
    expect(after.rows[0].name).toBe("Temp 2");
    await expectError(A, "select public.save_routine(null, 'Empty', null, null, '[]'::jsonb)", [], /1 to 30 exercises/);
  });

  it("is owner-only (folders, routines, exercises, save_routine)", async () => {
    for (const t of ["routine_folders", "routines", "routine_exercises"]) {
      expect((await as(B, (tx) => tx.query(`select 1 from public.${t}`))).rows).toHaveLength(0);
      expect((await as(null, (tx) => tx.query(`select 1 from public.${t}`))).rows).toHaveLength(0);
    }
    await as(B, (tx) => tx.query("update public.routines set name = 'x' where id = $1", [routineA]));
    await as(B, (tx) => tx.query("delete from public.routines where id = $1", [routineA]));
    await as(B, (tx) => tx.query("update public.routine_folders set name = 'x' where id = $1", [folderA]));
    expect((await db.query<{ name: string }>("select name from public.routines where id = $1", [routineA])).rows[0].name).toBe("Push");
    expect((await db.query<{ name: string }>("select name from public.routine_folders where id = $1", [folderA])).rows[0].name).toBe("Push pull legs");
    // B can't put a routine in A's folder, add exercises to A's routine, or overwrite it via save_routine.
    await expectError(B, "insert into public.routines (name, folder_id) values ('Sneaky', $1)", [folderA], /row-level security/);
    await expectError(B, "insert into public.routine_exercises (routine_id, position, exercise_slug, sets) values ($1, 3, 'barbell-back-squat', $2)", [routineA, SETS], /row-level security/);
    await expectError(B, "select public.save_routine($1, 'Mine now', null, null, $2::jsonb)", [routineA, JSON.stringify([EX("barbell-back-squat")])], /routine not found/);
    await expectError(B, "select public.save_routine(null, 'In A folder', null, $1, $2::jsonb)", [folderA, JSON.stringify([EX("barbell-back-squat")])], /row-level security/);
    await expectError(null, "select public.save_routine(null, 'Anon', null, null, $1::jsonb)", [JSON.stringify([EX("barbell-back-squat")])], /permission denied/);
  });

  it("checks shapes: names, set counts, rest, supersets", async () => {
    await expectError(A, "insert into public.routines (name) values ('   ')", [], /check constraint/);
    await expectError(A, "insert into public.routine_folders (name) values ('')", [], /check constraint/);
    await expectError(A, "insert into public.routine_exercises (routine_id, position, exercise_slug, sets) values ($1, 5, 'barbell-back-squat', '[]')", [routineA], /check constraint/);
    await expectError(A, "insert into public.routine_exercises (routine_id, position, exercise_slug, sets, rest_seconds) values ($1, 5, 'barbell-back-squat', $2, 700)", [routineA, SETS], /check constraint/);
    await expectError(A, "insert into public.routine_exercises (routine_id, position, exercise_slug, sets, superset_group) values ($1, 5, 'barbell-back-squat', $2, 16)", [routineA, SETS], /check constraint/);
  });

  it("deleting a folder keeps its routines (moved out); deleting a routine removes its exercises", async () => {
    const f = (await as(A, (tx) => tx.query<{ id: string }>("insert into public.routine_folders (name) values ('Old') returning id"))).rows[0].id;
    const r = await save(A, null, "Kept", f, [EX("barbell-back-squat")]);
    await as(A, (tx) => tx.query("delete from public.routine_folders where id = $1", [f]));
    expect((await as(A, (tx) => tx.query<{ folder_id: string | null }>("select folder_id from public.routines where id = $1", [r]))).rows[0].folder_id).toBeNull();
    await as(A, (tx) => tx.query("delete from public.routines where id = $1", [r]));
    expect((await db.query("select 1 from public.routine_exercises where routine_id = $1", [r])).rows).toHaveLength(0);
  });

  it("workouts may reference only the caller's own routine, and outlive it", async () => {
    const r = await save(A, null, "Legs", null, [EX("barbell-back-squat")]);
    await expectError(B, "insert into public.workout_logs (name, performed_on, routine_id) values ('Legs', '2026-12-09', $1)", [r], /row-level security/);
    const w = (
      await as(A, (tx) => tx.query<{ id: string }>("insert into public.workout_logs (name, performed_on, routine_id, finished_at) values ('Legs', '2026-12-09', $1, now()) returning id", [r]))
    ).rows[0].id;
    await as(A, (tx) => tx.query("delete from public.routines where id = $1", [r]));
    const row = await db.query<{ routine_id: string | null }>("select routine_id from public.workout_logs where id = $1", [w]);
    expect(row.rows[0].routine_id).toBeNull();
  });
});
