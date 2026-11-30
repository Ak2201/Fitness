/** Phase 6 tables in embedded Postgres: ai_usage + ai_quota_take, plan_adjustments. */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
let planA = "";

const take = (userId: string, feature: string, perHour: number, perDay: number) =>
  as(userId, (tx) => tx.query<{ id: string | null }>("select public.ai_quota_take($1, $2, $3) as id", [feature, perHour, perDay])).then((r) => r.rows[0].id);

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
});

describe("ai_quota_take", () => {
  it("allows calls up to the hourly limit, then refuses", async () => {
    const ids = [];
    for (let i = 0; i < 4; i++) ids.push(await take(A, "coach", 3, 100));
    expect(ids.slice(0, 3).every((id) => typeof id === "string")).toBe(true);
    expect(ids[3]).toBeNull();
  });

  it("limits are per user and per feature", async () => {
    expect(await take(B, "coach", 3, 100)).not.toBeNull();
    expect(await take(A, "parse_food", 3, 100)).not.toBeNull();
  });

  it("the daily limit applies too (older rows count for the day, not the hour)", async () => {
    await db.query("insert into public.ai_usage (user_id, feature, created_at) select $1, 'adaptive_explain', now() - interval '3 hours' from generate_series(1, 5)", [A]);
    expect(await take(A, "adaptive_explain", 10, 5)).toBeNull();
    expect(await take(A, "adaptive_explain", 10, 6)).not.toBeNull();
  });

  it("owner can record token counts on their own usage row", async () => {
    const id = await take(B, "parse_food", 10, 100);
    await as(B, (tx) => tx.query("update public.ai_usage set input_tokens = 1200, output_tokens = 300 where id = $1", [id]));
    const { rows } = await db.query<{ input_tokens: number }>("select input_tokens from public.ai_usage where id = $1", [id]);
    expect(rows[0].input_tokens).toBe(1200);
  });

  it("rejects bad limits, unknown features and signed-out callers", async () => {
    await expectError(A, "select public.ai_quota_take('coach', 0, 10)", [], /invalid limits/);
    await expectError(A, "select public.ai_quota_take('hack', 10, 10)", [], /check constraint/);
    await expectError(null, "select public.ai_quota_take('coach', 10, 10)", [], /permission denied/);
  });

  it("users can't see each other's usage", async () => {
    const { rows } = await as(B, (tx) => tx.query("select 1 from public.ai_usage where user_id = $1", [A]));
    expect(rows).toEqual([]);
  });
});

describe("plan_adjustments", () => {
  const INSERT = `insert into public.plan_adjustments (plan_id, created_on, observed_kg_per_week, planned_kg_per_week, suggested_delta, reason)
    values ($1, $2, -0.2, -0.5, $3, 'losing_too_slowly') returning id`;

  it("stores a suggestion; one per plan per day", async () => {
    await as(A, (tx) => tx.query(INSERT, [planA, "2026-12-01", -150]));
    await expectError(A, INSERT, [planA, "2026-12-01", -100], /duplicate key/);
  });

  it("only allows ±100/150 or 0 kcal", async () => {
    await expectError(A, INSERT, [planA, "2026-12-08", -300], /check constraint/);
  });

  it("can't attach to someone else's plan, or be seen by them", async () => {
    await expectError(B, INSERT, [planA, "2026-12-15", -100], /row-level security/);
    const { rows } = await as(B, (tx) => tx.query("select 1 from public.plan_adjustments"));
    expect(rows).toEqual([]);
  });
});
