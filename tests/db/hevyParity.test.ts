/** Phase 15 schema in embedded Postgres: settings, warm-up rest, archived custom exercises, workout photos, routine shares. */
import { createHash } from "node:crypto";
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
let workoutA = "";
let routineA = "";

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  workoutA = (await as(A, (tx) => tx.query<{ id: string }>("insert into public.workout_logs (name, performed_on) values ('Push', current_date) returning id"))).rows[0].id;
  routineA = (await as(A, (tx) => tx.query<{ id: string }>("insert into public.routines (name) values ('Push day') returning id"))).rows[0].id;
  await as(A, (tx) => tx.query("insert into public.routine_exercises (routine_id, exercise_slug, position, sets) values ($1, 'barbell-bench-press', 1, '[{\"type\":\"normal\",\"reps\":8}]')", [routineA]));
});

describe("profile settings and units", () => {
  it("workout settings must be a small object; length unit is cm or in", async () => {
    await as(A, (tx) => tx.query("update public.profiles set workout_settings = '{\"defaultRestSeconds\":120}', length_unit = 'in' where id = $1", [A]));
    await expectError(A, "update public.profiles set workout_settings = '[1]' where id = $1", [A], /check constraint/);
    await expectError(A, "update public.profiles set length_unit = 'ft' where id = $1", [A], /check constraint/);
  });
});

describe("custom exercises and measurements", () => {
  it("only custom exercises can be archived; new measurement sites save on their own", async () => {
    // The constraint itself (as the table owner): a library row can never be archived.
    let blocked = false;
    try {
      await db.query("update public.exercises set archived_at = now() where slug = 'barbell-bench-press'");
    } catch (e) {
      blocked = /exercises_archive_custom_only/.test(String(e));
    }
    expect(blocked).toBe(true);
    await as(A, (tx) => tx.query("insert into public.body_measurements (measured_on, calf_cm) values (current_date, 38.5)"));
    await expectError(A, "insert into public.body_measurements (measured_on, calf_cm) values (current_date - 1, 200)", [], /check constraint/);
  });
});

describe("workout photos", () => {
  it("owner only, under their own folder, on their own workout", async () => {
    await as(A, (tx) => tx.query("insert into public.workout_photos (workout_log_id, storage_path) values ($1, $2)", [workoutA, `${A}/workouts/p1.jpg`]));
    expect((await as(B, (tx) => tx.query("select id from public.workout_photos"))).rows).toHaveLength(0);
    await expectError(A, "insert into public.workout_photos (workout_log_id, storage_path) values ($1, $2)", [workoutA, `${B}/workouts/p2.jpg`], /row-level security/);
    await expectError(B, "insert into public.workout_photos (workout_log_id, storage_path) values ($1, $2)", [workoutA, `${B}/workouts/p3.jpg`], /row-level security/);
    await as(A, (tx) => tx.query("delete from public.workout_logs where id = $1", [workoutA]));
    expect((await db.query("select 1 from public.workout_photos")).rows).toHaveLength(0);
  });
});

describe("routine shares", () => {
  it("only the owner makes links; anyone with the token reads just that routine; revoking stops it", async () => {
    await as(A, (tx) => tx.query("insert into public.routine_shares (routine_id, token_hash) values ($1, $2)", [routineA, hash("tok-a")]));
    await expectError(B, "insert into public.routine_shares (routine_id, token_hash) values ($1, $2)", [routineA, hash("tok-b")], /row-level security/);
    expect((await as(B, (tx) => tx.query("select id from public.routine_shares"))).rows).toHaveLength(0);
    const shared = (await as(null, (tx) => tx.query<{ r: { name: string; exercises: { exerciseSlug: string }[] } | null }>("select public.shared_routine($1) as r", [hash("tok-a")]))).rows[0].r;
    expect(shared?.name).toBe("Push day");
    expect(shared?.exercises.map((e) => e.exerciseSlug)).toEqual(["barbell-bench-press"]);
    expect(JSON.stringify(shared)).not.toContain(A);
    expect((await as(null, (tx) => tx.query<{ r: unknown }>("select public.shared_routine($1) as r", [hash("nope")]))).rows[0].r).toBeNull();
    await as(A, (tx) => tx.query("delete from public.routine_shares where routine_id = $1", [routineA]));
    expect((await as(null, (tx) => tx.query<{ r: unknown }>("select public.shared_routine($1) as r", [hash("tok-a")]))).rows[0].r).toBeNull();
  });
});
