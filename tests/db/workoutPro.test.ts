/** Phase 7 tables in embedded Postgres: custom exercises, set types, workout_exercises, schedule, prefs, goal history. */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
let workoutA = "";
let workoutB = "";
let planA = "";

const count = async (userId: string | null, table: string) =>
  (await as(userId, (tx) => tx.query<{ n: number }>(`select count(*)::int as n from public.${table}`))).rows[0].n;

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  planA = (
    await as(A, (tx) =>
      tx.query<{ id: string }>(
        `insert into public.plans (version, goal, start_weight_kg, bmr, tdee, calorie_target, protein_g, fat_g, carb_g, training_days, minutes_per_session)
         values (1, 'lose', 80, 1780, 2759, 2209, 144, 61, 271, 4, 60) returning id`,
      ),
    )
  ).rows[0].id;
  workoutA = (await as(A, (tx) => tx.query<{ id: string }>("insert into public.workout_logs (name, performed_on) values ('A', '2026-12-01') returning id"))).rows[0].id;
  workoutB = (await as(B, (tx) => tx.query<{ id: string }>("insert into public.workout_logs (name, performed_on) values ('B', '2026-12-01') returning id"))).rows[0].id;
  await as(A, (tx) =>
    tx.query(
      `insert into public.exercises (slug, name, primary_muscle, equipment, pattern, mechanic, level, user_id)
       values ('custom-a1', 'My Landmine Press', 'shoulders', 'barbell', 'vertical_push', 'compound', 'beginner', $1)`,
      [A],
    ),
  );
});

describe("custom exercises", () => {
  it("are visible only to their owner; the library is visible to everyone", async () => {
    const a = await as(A, (tx) => tx.query("select 1 from public.exercises where slug = 'custom-a1'"));
    const b = await as(B, (tx) => tx.query("select 1 from public.exercises where slug = 'custom-a1'"));
    expect(a.rows).toHaveLength(1);
    expect(b.rows).toHaveLength(0);
    expect((await as(B, (tx) => tx.query("select 1 from public.exercises where slug = 'barbell-bench-press'"))).rows).toHaveLength(1);
  });

  it("must use a custom- slug and the caller as owner", async () => {
    await expectError(A, `insert into public.exercises (slug, name, primary_muscle, equipment, pattern, mechanic, level, user_id)
      values ('my-lift', 'Lift', 'chest', 'barbell', 'horizontal_push', 'compound', 'beginner', $1)`, [A], /row-level security/);
    await expectError(B, `insert into public.exercises (slug, name, primary_muscle, equipment, pattern, mechanic, level, user_id)
      values ('custom-b9', 'Lift', 'chest', 'barbell', 'horizontal_push', 'compound', 'beginner', $1)`, [A], /row-level security/);
  });

  it("the library can't be changed or deleted by users", async () => {
    await as(A, (tx) => tx.query("update public.exercises set name = 'Hacked' where slug = 'barbell-bench-press'"));
    await as(A, (tx) => tx.query("delete from public.exercises where slug = 'barbell-bench-press'"));
    const r = await db.query<{ name: string }>("select name from public.exercises where slug = 'barbell-bench-press'");
    expect(r.rows[0].name).not.toBe("Hacked");
  });

  it("another user can't log sets with someone's custom exercise", async () => {
    await expectError(B, `insert into public.workout_sets (workout_log_id, exercise_slug, position, set_number, weight_kg, reps)
      values ($1, 'custom-a1', 1, 1, 20, 8)`, [workoutB], /row-level security/);
    await as(A, (tx) => tx.query(`insert into public.workout_sets (workout_log_id, exercise_slug, position, set_number, weight_kg, reps)
      values ($1, 'custom-a1', 1, 1, 20, 8)`, [workoutA]));
  });
});

describe("workout_sets set types and targets", () => {
  it("is_warmup follows set_type", async () => {
    const r = await as(A, (tx) =>
      tx.query<{ is_warmup: boolean }>(
        `insert into public.workout_sets (workout_log_id, exercise_slug, position, set_number, weight_kg, reps, set_type, target_weight_kg, target_reps)
         values ($1, 'barbell-bench-press', 2, 1, 40, 10, 'warmup', 40, 10) returning is_warmup`,
        [workoutA],
      ),
    );
    expect(r.rows[0].is_warmup).toBe(true);
  });
  it("rejects unknown set types and can't write is_warmup directly", async () => {
    await expectError(A, `insert into public.workout_sets (workout_log_id, exercise_slug, position, set_number, weight_kg, reps, set_type)
      values ($1, 'barbell-bench-press', 2, 2, 40, 10, 'giant')`, [workoutA], /check constraint/);
    await expectError(A, `insert into public.workout_sets (workout_log_id, exercise_slug, position, set_number, weight_kg, reps, is_warmup)
      values ($1, 'barbell-bench-press', 2, 3, 40, 10, true)`, [workoutA]);
  });
});

describe("workout_exercises", () => {
  it("belongs to the owner's workout and is isolated", async () => {
    await as(A, (tx) =>
      tx.query("insert into public.workout_exercises (workout_log_id, position, exercise_slug, target_sets, rep_min, rep_max, superset_group) values ($1, 1, 'barbell-bench-press', 3, 6, 10, 1)", [workoutA]),
    );
    await expectError(B, "insert into public.workout_exercises (workout_log_id, position, exercise_slug, target_sets) values ($1, 2, 'pull-up', 3)", [workoutA], /row-level security/);
    expect(await count(A, "workout_exercises")).toBe(1);
    expect(await count(B, "workout_exercises")).toBe(0);
    await as(B, (tx) => tx.query("delete from public.workout_exercises"));
    expect(await count(A, "workout_exercises")).toBe(1);
  });
  it("one row per exercise per workout; rep range must be ordered", async () => {
    await expectError(A, "insert into public.workout_exercises (workout_log_id, position, exercise_slug, target_sets) values ($1, 2, 'barbell-bench-press', 3)", [workoutA], /duplicate key/);
    await expectError(A, "insert into public.workout_exercises (workout_log_id, position, exercise_slug, target_sets, rep_min, rep_max) values ($1, 3, 'pull-up', 3, 10, 6)", [workoutA], /check constraint/);
  });
});

describe("training_schedule", () => {
  it("one row per user with valid weekdays, isolated", async () => {
    await as(A, (tx) => tx.query(`insert into public.training_schedule (gym_days, cardio_days) values ('{1,2,4,5}', '{"badminton":[6,7]}')`));
    await expectError(A, "insert into public.training_schedule (gym_days) values ('{3}')", [], /duplicate key/);
    await expectError(B, "insert into public.training_schedule (gym_days) values ('{0,8}')", [], /check constraint/);
    await expectError(B, "insert into public.training_schedule (gym_days) values ('{}')", [], /check constraint/);
    await expectError(B, "insert into public.training_schedule (user_id, gym_days) values ($1, '{1}')", [A], /row-level security|duplicate key/);
    expect(await count(B, "training_schedule")).toBe(0);
    await as(B, (tx) => tx.query("update public.training_schedule set gym_days = '{7}'"));
    const r = await as(A, (tx) => tx.query<{ gym_days: number[] }>("select gym_days from public.training_schedule"));
    expect(r.rows[0].gym_days).toEqual([1, 2, 4, 5]);
  });
});

describe("exercise_prefs", () => {
  it("is isolated and validated", async () => {
    await as(A, (tx) => tx.query("insert into public.exercise_prefs (exercise_slug, rest_seconds, increment_kg, note) values ('barbell-bench-press', 120, 2.5, 'Pause at chest')"));
    await expectError(A, "insert into public.exercise_prefs (exercise_slug, rest_seconds) values ('pull-up', 9999)", [], /check constraint/);
    await expectError(B, "insert into public.exercise_prefs (exercise_slug) values ('custom-a1')", [], /row-level security|foreign key/);
    expect(await count(B, "exercise_prefs")).toBe(0);
  });
});

describe("goal_projections", () => {
  it("only for your own plan; one per plan per day; isolated", async () => {
    await as(A, (tx) =>
      tx.query(`insert into public.goal_projections (plan_id, projected_on, target_date, rate_kg_per_week, basis, reasons)
        values ($1, '2026-12-01', '2027-04-01', 0.4, 'energy', '[{"code":"ate_more","kcal":200}]')`, [planA]),
    );
    await expectError(A, `insert into public.goal_projections (plan_id, projected_on, rate_kg_per_week, basis) values ($1, '2026-12-01', 0.4, 'plan')`, [planA], /duplicate key/);
    await expectError(B, `insert into public.goal_projections (plan_id, projected_on, rate_kg_per_week, basis) values ($1, '2026-12-02', 0.4, 'plan')`, [planA], /row-level security/);
    expect(await count(B, "goal_projections")).toBe(0);
    expect(await count(null, "goal_projections")).toBe(0);
  });
});
