/**
 * Applies the real migrations to an embedded Postgres (PGlite, no Docker) on top of a
 * Supabase stand-in, then checks RLS isolation, triggers and constraints with real role switching.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const ROOT = process.cwd();
let db: PGlite;

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

/** Run `fn` as an API request: role `authenticated` with JWT sub = userId, or `anon` when null. */
async function as<T>(userId: string | null, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${userId ? "authenticated" : "anon"}`);
    await tx.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(userId ? { sub: userId, role: "authenticated" } : { role: "anon" }),
    ]);
    return fn(tx);
  });
}

/** Expect a statement to fail; runs in its own transaction so the failure doesn't poison others. */
async function expectError(userId: string | null, sql: string, params: unknown[] = [], match?: RegExp) {
  let error: unknown = null;
  try {
    await as(userId, (tx) => tx.query(sql, params));
  } catch (e) {
    error = e;
  }
  expect(error, `expected failure: ${sql}`).not.toBeNull();
  if (match) expect(String((error as Error).message)).toMatch(match);
}

const PLAN_COLS = [
  "user_id",
  "version",
  "goal",
  "start_weight_kg",
  "target_weight_kg",
  "weekly_rate_kg",
  "bmr",
  "tdee",
  "calorie_target",
  "protein_g",
  "fat_g",
  "carb_g",
  "training_days",
  "minutes_per_session",
  "cardio_types",
  "safety_flags",
] as const;

function planValues(userId: string, version: number, overrides: Record<string, unknown> = {}): unknown[] {
  const base: Record<string, unknown> = {
    user_id: userId,
    version,
    goal: "lose",
    start_weight_kg: 80,
    target_weight_kg: 72,
    weekly_rate_kg: 0.5,
    bmr: 1780,
    tdee: 2759,
    calorie_target: 2209,
    protein_g: 144,
    fat_g: 61,
    carb_g: 271,
    training_days: 4,
    minutes_per_session: 60,
    cardio_types: ["walking"],
    safety_flags: [],
    ...overrides,
  };
  return PLAN_COLS.map((c) => base[c]);
}

const INSERT_PLAN = `insert into public.plans (${PLAN_COLS.join(", ")}) values (${PLAN_COLS.map(
  (_, i) => `$${i + 1}`,
).join(", ")}) returning id`;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync(join(ROOT, "tests/db/supabase-stub.sql"), "utf8"));
  const dir = join(ROOT, "supabase/migrations");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(dir, file), "utf8"));
  }
  // Two users sign up (as Supabase Auth would, with elevated rights).
  await db.query("insert into auth.users (id, email) values ($1, 'a@example.test'), ($2, 'b@example.test')", [A, B]);
});

describe("sign-up trigger", () => {
  it("creates an empty profile for each new auth user", async () => {
    const { rows } = await db.query<{ id: string }>("select id from public.profiles order by id");
    expect(rows.map((r) => r.id)).toEqual([A, B]);
  });

  it("deleting an auth user cascades to their data", async () => {
    const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    await db.query("insert into auth.users (id) values ($1)", [C]);
    await as(C, (tx) => tx.query("insert into public.body_metrics (weight_kg) values (70)"));
    await db.query("delete from auth.users where id = $1", [C]);
    const { rows } = await db.query(
      "select 1 from public.profiles where id = $1 union all select 1 from public.body_metrics where user_id = $1",
      [C],
    );
    expect(rows).toEqual([]);
  });
});

describe("owner access", () => {
  it("A can update their profile and updated_at moves", async () => {
    const before = await db.query<{ updated_at: Date }>("select updated_at from public.profiles where id = $1", [A]);
    await new Promise((r) => setTimeout(r, 5));
    const res = await as(A, (tx) =>
      tx.query("update public.profiles set display_name = 'A', height_cm = 180 where id = $1 returning id", [A]),
    );
    expect(res.rows).toHaveLength(1);
    const after = await db.query<{ updated_at: Date }>("select updated_at from public.profiles where id = $1", [A]);
    expect(after.rows[0].updated_at.getTime()).toBeGreaterThan(before.rows[0].updated_at.getTime());
  });

  it("user_id defaults to the caller and A can read back their own rows", async () => {
    await as(A, (tx) => tx.query("insert into public.body_metrics (measured_on, weight_kg) values ('2026-12-01', 80)"));
    await as(A, (tx) => tx.query(INSERT_PLAN, planValues(A, 1)));
    const rows = await as(A, async (tx) => ({
      metrics: (await tx.query<{ user_id: string }>("select user_id from public.body_metrics")).rows,
      plans: (await tx.query<{ version: number }>("select version from public.plans")).rows,
      profiles: (await tx.query<{ id: string }>("select id from public.profiles")).rows,
    }));
    expect(rows.metrics).toEqual([{ user_id: A }]);
    expect(rows.plans).toEqual([{ version: 1 }]);
    expect(rows.profiles).toEqual([{ id: A }]);
  });
});

describe("cross-user isolation (B vs A)", () => {
  it("B cannot read A's rows", async () => {
    const seen = await as(B, async (tx) => ({
      profiles: (await tx.query("select id from public.profiles where id = $1", [A])).rows,
      metrics: (await tx.query("select id from public.body_metrics")).rows,
      plans: (await tx.query("select id from public.plans")).rows,
    }));
    expect(seen).toEqual({ profiles: [], metrics: [], plans: [] });
  });

  it("B's updates to A's rows affect nothing", async () => {
    const changed = await as(B, async (tx) => [
      (await tx.query("update public.profiles set display_name = 'hacked' where id = $1 returning id", [A])).rows.length,
      (await tx.query("update public.body_metrics set weight_kg = 50 returning id")).rows.length,
      (await tx.query("update public.plans set calorie_target = 900 returning id")).rows.length,
    ]);
    expect(changed).toEqual([0, 0, 0]);
    const plan = await db.query<{ calorie_target: number }>(
      "select calorie_target from public.plans where user_id = $1",
      [A],
    );
    expect(plan.rows[0].calorie_target).toBe(2209);
  });

  it("B's deletes of A's rows affect nothing", async () => {
    await as(B, async (tx) => {
      await tx.query("delete from public.body_metrics");
      await tx.query("delete from public.plans");
      await tx.query("delete from public.profiles where id = $1", [A]);
    });
    const { rows } = await db.query<{ n: number }>(
      `select (select count(*) from public.body_metrics where user_id = $1)::int
            + (select count(*) from public.plans where user_id = $1)::int
            + (select count(*) from public.profiles where id = $1)::int as n`,
      [A],
    );
    expect(rows[0].n).toBe(3);
  });

  it("B cannot insert rows owned by A", async () => {
    await expectError(B, "insert into public.body_metrics (user_id, weight_kg) values ($1, 60)", [A], /row-level security/);
    await expectError(B, INSERT_PLAN, planValues(A, 99), /row-level security/);
    await expectError(B, "insert into public.profiles (id) values ($1)", [A]);
  });

  it("B cannot hand their own row over to A", async () => {
    await as(B, (tx) => tx.query("insert into public.body_metrics (measured_on, weight_kg) values ('2026-12-01', 65)"));
    await expectError(B, "update public.body_metrics set user_id = $1", [A], /row-level security/);
  });
});

describe("signed-out (anon)", () => {
  it("sees nothing", async () => {
    const seen = await as(null, async (tx) => [
      (await tx.query("select 1 from public.profiles")).rows.length,
      (await tx.query("select 1 from public.body_metrics")).rows.length,
      (await tx.query("select 1 from public.plans")).rows.length,
    ]);
    expect(seen).toEqual([0, 0, 0]);
  });

  it("cannot insert", async () => {
    await expectError(null, "insert into public.body_metrics (user_id, weight_kg) values ($1, 60)", [A]);
  });
});

describe("constraints", () => {
  it("one plan per version per user", async () => {
    await expectError(A, INSERT_PLAN, planValues(A, 1), /duplicate key/);
  });

  it("one weigh-in per user per day", async () => {
    await expectError(
      A,
      "insert into public.body_metrics (measured_on, weight_kg) values ('2026-12-01', 81)",
      [],
      /duplicate key/,
    );
  });

  it.each([
    ["weekly rate above 2 kg", { weekly_rate_kg: 2.5 }],
    ["unknown cardio type", { cardio_types: ["skydiving"] }],
    ["unknown safety flag", { safety_flags: ["MADE_UP"] }],
    ["unknown goal", { goal: "bulk" }],
    ["training days above 7", { training_days: 8 }],
    ["session under 15 min", { minutes_per_session: 10 }],
    ["zero calorie target", { calorie_target: 0 }],
  ])("rejects a plan with %s", async (_label, overrides) => {
    await expectError(A, INSERT_PLAN, planValues(A, 50, overrides), /violates check constraint/);
  });

  it.each([
    ["height under 100 cm", "update public.profiles set height_cm = 99 where id = $1"],
    ["unknown sex", "update public.profiles set sex = 'x' where id = $1"],
    ["unknown activity level", "update public.profiles set activity_level = 'athlete' where id = $1"],
    ["name over 80 chars", "update public.profiles set display_name = repeat('x', 81) where id = $1"],
  ])("rejects a profile with %s", async (_label, sql) => {
    await expectError(A, sql, [A], /violates check constraint/);
  });

  it("rejects out-of-range weight and body fat", async () => {
    await expectError(
      A,
      "insert into public.body_metrics (measured_on, weight_kg) values ('2026-12-05', 20)",
      [],
      /check constraint/,
    );
    await expectError(
      A,
      "insert into public.body_metrics (measured_on, weight_kg, body_fat_pct) values ('2026-12-06', 70, 80)",
      [],
      /check constraint/,
    );
  });

  it("accepts every value the app itself can produce", async () => {
    await as(A, (tx) =>
      tx.query(
        INSERT_PLAN,
        planValues(A, 2, {
          goal: "gain",
          weekly_rate_kg: 2,
          cardio_types: ["walking", "running", "cycling", "swimming", "rowing", "elliptical", "hiit", "badminton", "other"],
          safety_flags: [
            "DEFICIT_CAPPED",
            "SURPLUS_CAPPED",
            "BELOW_SAFE_MINIMUM",
            "CARBS_NEGATIVE",
            "AGGRESSIVE_RATE",
            "UNDER_18",
          ],
        }),
      ),
    );
  });
});
