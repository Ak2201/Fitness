/**
 * Phase 2 tables in embedded Postgres: exercise library, programs, create_program RPC, RLS.
 */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { buildProgram } from "@/lib/training/buildProgram";
import { EXERCISES } from "@/lib/training/library";
import { loadExercises, SEED_MIGRATION, toSeedSql } from "../../scripts/exercise-seed.mjs";
import { readFileSync } from "node:fs";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
let planA = "";
let planB = "";

const program = buildProgram({
  trainingDays: 4,
  minutesPerSession: 60,
  experience: "intermediate",
  goal: "lose",
  cardioTypes: ["walking", "badminton"],
});
const exerciseCount = program.sessions.reduce((t, s) => t + s.exercises.length, 0);

async function insertPlan(userId: string): Promise<string> {
  const { rows } = await as(userId, (tx) =>
    tx.query<{ id: string }>(
      `insert into public.plans (version, goal, start_weight_kg, bmr, tdee, calorie_target, protein_g, fat_g, carb_g,
         training_days, minutes_per_session, training_day_calories, rest_day_calories, training_day_carb_g, rest_day_carb_g)
       values (1, 'lose', 80, 1780, 2759, 2209, 144, 61, 271, 4, 60, 2397, 1957, 318, 208) returning id`,
    ),
  );
  return rows[0].id;
}

const createProgram = (userId: string, planId: string, payload: unknown = program) =>
  as(userId, (tx) =>
    tx.query<{ id: string }>("select public.create_program($1, $2::jsonb) as id", [planId, JSON.stringify(payload)]),
  );

const countFor = async (table: string, userId: string) =>
  (await db.query<{ n: number }>(`select count(*)::int as n from public.${table} where user_id = $1`, [userId])).rows[0].n;

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  planA = await insertPlan(A);
  planB = await insertPlan(B);
});

describe("exercise library", () => {
  it("seed migration is in sync with src/data/exercises.json", () => {
    expect(readFileSync(SEED_MIGRATION, "utf8")).toBe(toSeedSql(loadExercises()));
  });

  it("is fully seeded and readable by signed-in users", async () => {
    const { rows } = await as(A, (tx) => tx.query<{ n: number }>("select count(*)::int as n from public.exercises"));
    expect(rows[0].n).toBe(EXERCISES.length);
    const one = await as(A, (tx) =>
      tx.query<{ name: string; instructions: string[] }>("select name, instructions from public.exercises where slug = 'barbell-back-squat'"),
    );
    expect(one.rows[0].name).toBe("Barbell Back Squat");
    expect(one.rows[0].instructions.length).toBeGreaterThan(1);
  });

  it("is hidden from signed-out users (no RLS policy for anon)", async () => {
    const { rows } = await as(null, (tx) => tx.query("select 1 from public.exercises limit 1"));
    expect(rows).toEqual([]);
  });

  it("cannot be changed through the API", async () => {
    // Since Phase 7 users may write their own custom rows, so library writes match no rows instead of erroring.
    await as(A, (tx) => tx.query("update public.exercises set name = 'Hacked' where slug = 'push-up'"));
    await as(A, (tx) => tx.query("delete from public.exercises where slug = 'push-up'"));
    const still = await db.query<{ name: string }>("select name from public.exercises where slug = 'push-up'");
    expect(still.rows[0].name).not.toBe("Hacked");
    await expectError(
      A,
      "insert into public.exercises (slug, name, primary_muscle, equipment, pattern, mechanic, level) values ('x-y', 'XY', 'chest', 'barbell', 'squat', 'compound', 'beginner')",
      [],
      /permission denied|row-level security/,
    );
  });
});

describe("create_program", () => {
  it("saves the program, sessions and exercises for the caller's plan", async () => {
    const { rows } = await createProgram(A, planA);
    expect(rows[0].id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await countFor("workout_programs", A)).toBe(1);
    expect(await countFor("program_sessions", A)).toBe(program.sessions.length);
    expect(await countFor("program_exercises", A)).toBe(exerciseCount);

    const sessions = await as(A, (tx) =>
      tx.query<{ day_of_week: number; name: string }>("select day_of_week, name from public.program_sessions order by day_of_week"),
    );
    expect(sessions.rows).toEqual(program.sessions.map((s) => ({ day_of_week: s.dayOfWeek, name: s.name })));

    const first = await as(A, (tx) =>
      tx.query<{ exercise_slug: string; position: number; sets: number; rep_min: number; rep_max: number }>(
        `select e.exercise_slug, e.position, e.sets, e.rep_min, e.rep_max from public.program_exercises e
         join public.program_sessions s on s.id = e.session_id where s.day_of_week = 1 order by e.position limit 1`,
      ),
    );
    const p0 = program.sessions[0].exercises[0];
    expect(first.rows[0]).toEqual({ exercise_slug: p0.slug, position: 1, sets: p0.sets, rep_min: p0.repMin, rep_max: p0.repMax });

    const stored = await as(A, (tx) =>
      tx.query<{ progression: unknown; cardio_plan: unknown }>("select progression, cardio_plan from public.workout_programs"),
    );
    expect(stored.rows[0].progression).toEqual(program.progression);
    expect(stored.rows[0].cardio_plan).toEqual(program.cardio);
  });

  it("allows only one program per plan", async () => {
    await expectError(A, "select public.create_program($1, $2::jsonb)", [planA, JSON.stringify(program)], /duplicate key/);
  });

  it("refuses to attach a program to someone else's plan, leaving nothing behind", async () => {
    await expectError(B, "select public.create_program($1, $2::jsonb)", [planA, JSON.stringify(program)], /row-level security/);
    expect(await countFor("workout_programs", B)).toBe(0);
    expect(await countFor("program_sessions", B)).toBe(0);
  });

  it("is atomic: a bad exercise rolls back the whole program", async () => {
    const broken = structuredClone(program);
    broken.sessions[2].exercises[3].slug = "not-a-real-exercise";
    await expectError(B, "select public.create_program($1, $2::jsonb)", [planB, JSON.stringify(broken)], /foreign key/);
    expect(await countFor("workout_programs", B)).toBe(0);
    expect(await countFor("program_sessions", B)).toBe(0);
    expect(await countFor("program_exercises", B)).toBe(0);
  });

  it("can't be called by signed-out users", async () => {
    await expectError(null, "select public.create_program($1, $2::jsonb)", [planB, JSON.stringify(program)], /permission denied/);
  });
});

describe("program isolation", () => {
  it("B cannot see A's program, sessions or exercises", async () => {
    const seen = await as(B, async (tx) => [
      (await tx.query("select 1 from public.workout_programs")).rows.length,
      (await tx.query("select 1 from public.program_sessions")).rows.length,
      (await tx.query("select 1 from public.program_exercises")).rows.length,
    ]);
    expect(seen).toEqual([0, 0, 0]);
  });

  it("B cannot change or delete A's program rows", async () => {
    const changed = await as(B, async (tx) => [
      (await tx.query("update public.program_exercises set sets = 10 returning id")).rows.length,
      (await tx.query("update public.program_sessions set name = 'x' returning id")).rows.length,
      (await tx.query("delete from public.workout_programs returning id")).rows.length,
    ]);
    expect(changed).toEqual([0, 0, 0]);
    expect(await countFor("program_exercises", A)).toBe(exerciseCount);
  });

  it("B cannot add a session to A's program or an exercise to A's session", async () => {
    const programA = (await db.query<{ id: string }>("select id from public.workout_programs where user_id = $1", [A])).rows[0].id;
    const sessionA = (await db.query<{ id: string }>("select id from public.program_sessions where user_id = $1 limit 1", [A])).rows[0].id;
    await expectError(
      B,
      "insert into public.program_sessions (program_id, day_of_week, name, kind) values ($1, 7, 'Sneaky', 'lifting')",
      [programA],
      /row-level security/,
    );
    await expectError(
      B,
      "insert into public.program_exercises (session_id, position, exercise_slug, sets, rep_min, rep_max, rest_seconds) values ($1, 19, 'push-up', 3, 8, 12, 60)",
      [sessionA],
      /row-level security/,
    );
  });

  it("deleting a plan deletes its program", async () => {
    const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    await db.query("insert into auth.users (id) values ($1)", [C]);
    const planC = await insertPlan(C);
    await createProgram(C, planC);
    await as(C, (tx) => tx.query("delete from public.plans where id = $1", [planC]));
    expect(await countFor("workout_programs", C)).toBe(0);
    expect(await countFor("program_exercises", C)).toBe(0);
  });
});

describe("constraints", () => {
  it("rejects bad prescriptions", async () => {
    const bad = structuredClone(program);
    bad.sessions[0].exercises[0].repMin = 12;
    bad.sessions[0].exercises[0].repMax = 8;
    await expectError(B, "select public.create_program($1, $2::jsonb)", [planB, JSON.stringify(bad)], /check constraint/);
  });

  it("rejects an unknown split", async () => {
    await expectError(B, "select public.create_program($1, $2::jsonb)", [planB, JSON.stringify({ ...program, split: "bro_split" })], /check constraint/);
  });
});
