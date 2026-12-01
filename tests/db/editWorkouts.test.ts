/** Phase 9 stage 3 in embedded Postgres: editing finished workouts (owner-only, stays finished) and deleting them. */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

async function finishedWorkout(user: string, name = "Push"): Promise<string> {
  const w = await as(user, (tx) =>
    tx.query<{ id: string }>(
      `insert into public.workout_logs (name, performed_on, started_at, finished_at, duration_seconds)
       values ($1, '2026-11-30', '2026-11-30T09:00:00Z', '2026-11-30T10:00:00Z', 3600) returning id`,
      [name],
    ),
  );
  const id = w.rows[0].id;
  await as(user, async (tx) => {
    await tx.query(
      "insert into public.workout_exercises (workout_log_id, position, exercise_slug, target_sets) values ($1, 1, 'barbell-bench-press', 3), ($1, 2, 'dumbbell-bench-press', 3)",
      [id],
    );
    await tx.query(
      "insert into public.workout_sets (workout_log_id, exercise_slug, position, set_number, weight_kg, reps, set_type) values ($1, 'barbell-bench-press', 1, 1, 60, 8, 'normal'), ($1, 'barbell-bench-press', 1, 2, 60, 7, 'normal')",
      [id],
    );
  });
  return id;
}

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
});

describe("editing finished workouts", () => {
  it("the owner can change title, notes, date, times and sets", async () => {
    const id = await finishedWorkout(A);
    await as(A, async (tx) => {
      await tx.query(
        `update public.workout_logs set name = 'Push (heavy)', notes = 'Good', performed_on = '2026-11-29',
           started_at = '2026-11-29T18:00:00Z', finished_at = '2026-11-29T19:15:00Z', duration_seconds = 4500 where id = $1`,
        [id],
      );
      await tx.query("update public.workout_sets set weight_kg = 62.5, set_type = 'failure' where workout_log_id = $1 and set_number = 2", [id]);
      // Replacing an exercise in edit mode moves its sets (same tracking type).
      await tx.query("update public.workout_sets set exercise_slug = 'incline-barbell-bench-press' where workout_log_id = $1 and exercise_slug = 'barbell-bench-press'", [id]);
    });
    const w = await as(A, (tx) => tx.query<{ name: string; performed_on: string; finished_at: Date }>("select name, performed_on::text, finished_at from public.workout_logs where id = $1", [id]));
    expect(w.rows[0]).toMatchObject({ name: "Push (heavy)", performed_on: "2026-11-29" });
    const s = await as(A, (tx) => tx.query<{ exercise_slug: string; weight_kg: string; set_type: string }>("select exercise_slug, weight_kg::text, set_type from public.workout_sets where workout_log_id = $1 order by set_number", [id]));
    expect(s.rows).toEqual([
      { exercise_slug: "incline-barbell-bench-press", weight_kg: "60.00", set_type: "normal" },
      { exercise_slug: "incline-barbell-bench-press", weight_kg: "62.50", set_type: "failure" },
    ]);
  });

  it("a finished workout can't be reopened (so the one-open-workout rule always holds)", async () => {
    const id = await finishedWorkout(A, "Legs");
    await expectError(A, "update public.workout_logs set finished_at = null where id = $1", [id], /stays finished/);
    // Even with another workout open, editing a finished one is fine.
    await as(A, (tx) => tx.query("insert into public.workout_logs (name, performed_on) values ('Live', '2026-12-01')"));
    await as(A, (tx) => tx.query("update public.workout_logs set name = 'Legs day' where id = $1", [id]));
    const open = await as(A, (tx) => tx.query("select 1 from public.workout_logs where finished_at is null"));
    expect(open.rows).toHaveLength(1);
  });

  it("the finish time can't move before the start", async () => {
    const id = await finishedWorkout(A, "Pull");
    await expectError(A, "update public.workout_logs set finished_at = started_at - interval '1 minute' where id = $1", [id]);
    await expectError(A, "update public.workout_logs set duration_seconds = 90000 where id = $1", [id]);
  });

  it("another user can't edit or delete it, nor its sets and exercises", async () => {
    const id = await finishedWorkout(A, "Arms");
    const r = await as(B, async (tx) => ({
      log: (await tx.query("update public.workout_logs set name = 'Mine' where id = $1 returning id", [id])).rows,
      sets: (await tx.query("update public.workout_sets set reps = 1 where workout_log_id = $1 returning id", [id])).rows,
      exercises: (await tx.query("update public.workout_exercises set position = 9 where workout_log_id = $1 returning id", [id])).rows,
      deleted: (await tx.query("delete from public.workout_logs where id = $1 returning id", [id])).rows,
      setsDeleted: (await tx.query("delete from public.workout_sets where workout_log_id = $1 returning id", [id])).rows,
    }));
    expect(r).toEqual({ log: [], sets: [], exercises: [], deleted: [], setsDeleted: [] });
    // B can't add sets to A's workout either.
    await expectError(B, "insert into public.workout_sets (workout_log_id, exercise_slug, position, set_number, weight_kg, reps) values ($1, 'barbell-bench-press', 1, 9, 50, 5)", [id], /row-level security/);
    const name = await as(A, (tx) => tx.query<{ name: string }>("select name from public.workout_logs where id = $1", [id]));
    expect(name.rows[0].name).toBe("Arms");
  });

  it("deleting a workout removes its exercises and sets", async () => {
    const id = await finishedWorkout(A, "Gone");
    await as(A, (tx) => tx.query("delete from public.workout_logs where id = $1 and finished_at is not null", [id]));
    const left = await as(A, async (tx) => ({
      sets: (await tx.query("select 1 from public.workout_sets where workout_log_id = $1", [id])).rows.length,
      exercises: (await tx.query("select 1 from public.workout_exercises where workout_log_id = $1", [id])).rows.length,
    }));
    expect(left).toEqual({ sets: 0, exercises: 0 });
  });
});
