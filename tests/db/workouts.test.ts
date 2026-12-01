/** Phase 4 tables in embedded Postgres: workout_logs and workout_sets. */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { buildProgram } from "@/lib/training/buildProgram";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
let sessionA = "";
let workoutA = "";

const INSERT_SET = `insert into public.workout_sets (workout_log_id, exercise_slug, position, set_number, weight_kg, reps, rpe)
  values ($1, $2, $3, $4, $5, $6, $7) returning id`;

async function setupProgram(userId: string): Promise<string> {
  const plan = await as(userId, (tx) =>
    tx.query<{ id: string }>(
      `insert into public.plans (version, goal, start_weight_kg, bmr, tdee, calorie_target, protein_g, fat_g, carb_g, training_days, minutes_per_session)
       values (1, 'lose', 80, 1780, 2759, 2209, 144, 61, 271, 4, 60) returning id`,
    ),
  );
  const program = buildProgram({ trainingDays: 4, minutesPerSession: 60, experience: "intermediate", goal: "lose", cardioTypes: [] });
  await as(userId, (tx) => tx.query("select public.create_program($1, $2::jsonb)", [plan.rows[0].id, JSON.stringify(program)]));
  const s = await as(userId, (tx) => tx.query<{ id: string }>("select id from public.program_sessions where day_of_week = 1"));
  return s.rows[0].id;
}

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  sessionA = await setupProgram(A);
  workoutA = (
    await as(A, (tx) =>
      tx.query<{ id: string }>("insert into public.workout_logs (session_id, name, performed_on) values ($1, 'Upper A', '2026-11-30') returning id", [sessionA]),
    )
  ).rows[0].id;
  await as(A, (tx) => tx.query(INSERT_SET, [workoutA, "barbell-bench-press", 1, 1, 80, 8, 8]));
});

describe("workout_logs", () => {
  it("allows only one workout in progress per user", async () => {
    await expectError(A, "insert into public.workout_logs (name, performed_on) values ('Extra', '2026-11-30')", [], /duplicate key/);
    await as(A, (tx) => tx.query("update public.workout_logs set finished_at = now() where id = $1", [workoutA]));
    await as(A, (tx) => tx.query("insert into public.workout_logs (name, performed_on) values ('Next', '2026-12-01')"));
  });

  it("can't link to someone else's session", async () => {
    await expectError(B, "insert into public.workout_logs (session_id, name, performed_on) values ($1, 'Sneaky', '2026-11-30')", [sessionA], /row-level security/);
  });

  it("finish can't be before start", async () => {
    await expectError(B, "insert into public.workout_logs (name, performed_on, started_at, finished_at) values ('X', '2026-11-30', now(), now() - interval '1 hour')", [], /check constraint/);
  });
});

describe("workout_sets", () => {
  it("one row per exercise set number in a workout", async () => {
    await expectError(A, INSERT_SET, [workoutA, "barbell-bench-press", 1, 1, 82.5, 6, null], /duplicate key/);
  });

  it.each([
    ["unknown exercise", ["made-up-lift", 1, 2, 50, 5, null], /foreign key|row-level security/],
    ["negative weight", ["barbell-bench-press", 1, 3, -1, 5, null], /check constraint/],
    ["101 reps", ["barbell-bench-press", 1, 3, 50, 101, null], /check constraint/],
    ["RPE 4", ["barbell-bench-press", 1, 3, 50, 5, 4], /check constraint/],
    ["RPE 7.3", ["barbell-bench-press", 1, 3, 50, 5, 7.3], /check constraint/],
  ])("rejects %s", async (_label, values, match) => {
    await expectError(A, INSERT_SET, [workoutA, ...(values as unknown[])], match as RegExp);
  });

  it("accepts RPE in half steps and bodyweight sets", async () => {
    await as(A, (tx) => tx.query(INSERT_SET, [workoutA, "pull-up", 4, 1, 0, 10, 7.5]));
  });
});

describe("isolation", () => {
  it("B can't see, change or delete A's workouts or sets", async () => {
    const seen = await as(B, async (tx) => [
      (await tx.query("select 1 from public.workout_logs where user_id = $1", [A])).rows.length,
      (await tx.query("select 1 from public.workout_sets")).rows.length,
      (await tx.query("update public.workout_sets set reps = 99 returning id")).rows.length,
      (await tx.query("delete from public.workout_logs where id = $1 returning id", [workoutA])).rows.length,
    ]);
    expect(seen).toEqual([0, 0, 0, 0]);
  });

  it("B can't add a set to A's workout", async () => {
    await expectError(B, INSERT_SET, [workoutA, "barbell-row", 2, 1, 60, 8, null], /row-level security/);
  });

  it("signed-out users see nothing", async () => {
    const seen = await as(null, async (tx) => [
      (await tx.query("select 1 from public.workout_logs")).rows.length,
      (await tx.query("select 1 from public.workout_sets")).rows.length,
    ]);
    expect(seen).toEqual([0, 0]);
  });
});

describe("history survives program changes", () => {
  it("deleting the plan (and its sessions) keeps workouts and sets", async () => {
    await as(A, (tx) => tx.query("delete from public.plans"));
    const { rows } = await as(A, (tx) =>
      tx.query<{ session_id: string | null; sets: number }>(
        "select w.session_id, (select count(*)::int from public.workout_sets s where s.workout_log_id = w.id) as sets from public.workout_logs w where w.id = $1",
        [workoutA],
      ),
    );
    expect(rows[0]).toEqual({ session_id: null, sets: 2 });
  });

  it("deleting a workout deletes its sets", async () => {
    await as(A, (tx) => tx.query("delete from public.workout_logs where id = $1", [workoutA]));
    expect((await db.query("select 1 from public.workout_sets where workout_log_id = $1", [workoutA])).rows).toEqual([]);
  });
});
