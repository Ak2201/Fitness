/** Phase 8 Shortcut tokens in embedded Postgres: owner-only token list, and the token-scoped write functions. */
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
const TOKEN_A = "fp_tokenA_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const HASH_A = hash(TOKEN_A);
const today = new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  await as(A, (tx) => tx.query("insert into public.access_tokens (name, token_hash, prefix) values ('iPhone', $1, 'tokenA')", [HASH_A]));
});

describe("access_tokens", () => {
  it("only the owner sees their tokens; nobody can edit usage counters", async () => {
    expect((await as(A, (tx) => tx.query("select name from public.access_tokens"))).rows).toHaveLength(1);
    expect((await as(B, (tx) => tx.query("select name from public.access_tokens"))).rows).toHaveLength(0);
    expect((await as(null, (tx) => tx.query("select name from public.access_tokens"))).rows).toHaveLength(0);
    await expectError(A, "update public.access_tokens set window_uses = 0", [], /permission denied/);
  });

  it("can't be created for someone else, and B can't delete A's token", async () => {
    await expectError(B, "insert into public.access_tokens (user_id, name, token_hash, prefix) values ($1, 'x', $2, 'abcdef')", [A, hash("x")], /row-level security/);
    await as(B, (tx) => tx.query("delete from public.access_tokens"));
    expect((await db.query("select 1 from public.access_tokens where token_hash = $1", [HASH_A])).rows).toHaveLength(1);
  });

  it("only hashes are stored", async () => {
    await expectError(A, "insert into public.access_tokens (name, token_hash, prefix) values ('raw', 'fp_plain_token', 'abcdef')", [], /check constraint/);
  });
});

describe("shortcut functions", () => {
  it("log a weight for the token's owner only (and replace that day's weight)", async () => {
    await as(null, (tx) => tx.query("select public.shortcut_log_weight($1, $2::date, 80.4)", [HASH_A, today]));
    await as(null, (tx) => tx.query("select public.shortcut_log_weight($1, $2::date, 80.1)", [HASH_A, today]));
    const r = await db.query<{ user_id: string; weight_kg: string; source: string }>("select user_id, weight_kg, source from public.body_metrics");
    expect(r.rows).toEqual([{ user_id: A, weight_kg: "80.10", source: "manual" }]);
  });

  it("quick add creates one quick-add entry for the owner", async () => {
    await as(null, (tx) => tx.query("select public.shortcut_quick_add($1, $2::date, 'lunch', 'Office lunch', 650, 30, 70, 20)", [HASH_A, today]));
    const r = await db.query<{ user_id: string; calories: string; source: string }>("select user_id, calories, source from public.food_logs");
    expect(r.rows).toEqual([{ user_id: A, calories: "650.0", source: "quick_add" }]);
  });

  it("Health sync updates the day's energy and never overwrites a weight you logged", async () => {
    const day = async (kcal: number | null, kg: number | null) =>
      (await as(null, (tx) => tx.query<{ r: { energy: boolean; weighIn: boolean } }>("select public.shortcut_health_day($1, $2::date, $3, $4) as r", [HASH_A, today, kcal, kg]))).rows[0].r;
    expect(await day(300, 79)).toEqual({ energy: true, weighIn: false }); // today's manual 80.1 stays
    expect(await day(540, null)).toEqual({ energy: true, weighIn: false });
    const e = await db.query<{ active_kcal: string }>("select active_kcal from public.daily_energy where user_id = $1", [A]);
    expect(e.rows).toEqual([{ active_kcal: "540.0" }]);
    expect((await db.query<{ weight_kg: string }>("select weight_kg from public.body_metrics")).rows[0].weight_kg).toBe("80.10");
  });

  it("Health sync (v2): steps with energy, Watch workouts added once, export duplicates skipped, kcal estimated when missing", async () => {
    type R = { energy: boolean; weighIn: boolean; workoutsAdded: number };
    const sync = async (kcal: number | null, steps: number | null, workouts: unknown[]) =>
      (
        await as(null, (tx) =>
          tx.query<{ r: R }>("select public.shortcut_health_sync($1, $2::date, $3, null, $4, $5::jsonb) as r", [HASH_A, today, kcal, steps, JSON.stringify(workouts)]),
        )
      ).rows[0].r;
    const run = { externalId: "ah-00000000000000a1", performedOn: today, startedAt: `${today}T06:00:00Z`, type: "running", name: "Running", durationMin: 30, calories: 300, met: 9.8 };
    const walk = { ...run, externalId: "ah-00000000000000a2", startedAt: `${today}T12:00:00Z`, type: "walking", name: "Walking", calories: null, met: 3.5 };
    expect(await sync(610, 8000, [run, walk])).toEqual({ energy: true, weighIn: false, workoutsAdded: 2 });
    expect(await sync(650, null, [run])).toEqual({ energy: true, weighIn: false, workoutsAdded: 0 });
    const e = await db.query<{ active_kcal: string; steps: number }>("select active_kcal, steps from public.daily_energy where user_id = $1", [A]);
    expect(e.rows).toEqual([{ active_kcal: "650.0", steps: 8000 }]); // a run without steps keeps the last count
    const acts = await db.query<{ type: string; calories: string; calories_estimated: boolean }>(
      "select type, calories, calories_estimated from public.activity_logs where user_id = $1 order by started_at",
      [A],
    );
    // walk: (3.5 − 1) × 80.1 kg × 0.5 h ≈ 100
    expect(acts.rows).toEqual([
      { type: "running", calories: "300.0", calories_estimated: false },
      { type: "walking", calories: "100.0", calories_estimated: true },
    ]);
    // The same run arriving from the full Health export (different id) isn't added twice, and vice versa.
    const dup = { ...run, externalId: "ah-00000000000000b1", startedAt: `${today}T06:00:30Z` };
    expect((await sync(null, null, [dup])).workoutsAdded).toBe(0);
    expect((await as(B, (tx) => tx.query("select 1 from public.activity_logs"))).rows).toHaveLength(0);
    await expectError(A, "select public.shortcut_health_sync($1, $2::date, 1, null, null, '[]'::jsonb)", [HASH_A, today], /permission denied/);
    await expectError(null, "select public.shortcut_health_sync($1, $2::date, null, null, null, $3::jsonb)", [HASH_A, today, JSON.stringify([{ ...run, externalId: "ah-00000000000000c1", startedAt: `${today}T20:00:00Z`, durationMin: 5000 }])], /check constraint/);
  });

  it("Health sync (Phase 12): a strength workout at the same time as a gym session in the app (e.g. from the watch) isn't added again", async () => {
    await as(A, (tx) => tx.query("insert into public.workout_logs (name, performed_on, started_at, finished_at) values ('Push', $1::date, $2::timestamptz, $3::timestamptz)", [today, `${today}T17:00:00Z`, `${today}T18:00:00Z`]));
    const strength = { externalId: "ah-00000000000000d1", performedOn: today, startedAt: `${today}T17:01:30Z`, type: "strength", name: "Traditional Strength Training", durationMin: 60, calories: 320, met: 5 };
    const sync = async (workouts: unknown[]) =>
      (await as(null, (tx) => tx.query<{ r: { workoutsAdded: number } }>("select public.shortcut_health_sync($1, $2::date, null, null, null, $3::jsonb) as r", [HASH_A, today, JSON.stringify(workouts)]))).rows[0].r.workoutsAdded;
    expect(await sync([strength])).toBe(0);
    // A strength workout at another time, or a run at the same time, is still added.
    expect(await sync([{ ...strength, externalId: "ah-00000000000000d2", startedAt: `${today}T07:00:00Z` }])).toBe(1);
    expect(await sync([{ ...strength, externalId: "ah-00000000000000d3", type: "running", name: "Running" }])).toBe(1);
  });

  it("refuses unknown tokens, dates out of range, and bad values", async () => {
    await expectError(null, "select public.shortcut_log_weight($1, $2::date, 80)", [hash("nope"), today], /invalid token/);
    await expectError(null, "select public.shortcut_log_weight('not-a-hash', $1::date, 80)", [today], /invalid token/);
    await expectError(null, "select public.shortcut_log_weight($1, '2020-01-01'::date, 80)", [HASH_A], /date out of range/);
    await expectError(null, "select public.shortcut_log_weight($1, $2::date, 900)", [HASH_A, today], /check constraint/);
  });

  it("signed-in users can't call them directly, and internals are private", async () => {
    await expectError(A, "select public.shortcut_log_weight($1, $2::date, 80)", [HASH_A, today], /permission denied/);
    await expectError(null, "select private.token_user($1)", [HASH_A], /permission denied/);
  });

  it("rate limit: at most 120 requests an hour per token", async () => {
    await db.query("update public.access_tokens set window_started = now(), window_uses = 120 where token_hash = $1", [HASH_A]);
    await expectError(null, "select public.shortcut_context($1)", [HASH_A], /rate limited/);
    await db.query("update public.access_tokens set window_started = now() - interval '2 hours' where token_hash = $1", [HASH_A]);
    const ctx = await as(null, (tx) => tx.query<{ c: unknown }>("select public.shortcut_context($1) as c", [HASH_A]));
    expect(ctx.rows[0].c).toEqual({ timezone: null });
    const used = await db.query<{ window_uses: number; last_used_at: string | null }>("select window_uses, last_used_at from public.access_tokens where token_hash = $1", [HASH_A]);
    expect(used.rows[0].window_uses).toBe(1);
    expect(used.rows[0].last_used_at).not.toBeNull();
  });

  it("deleting the token stops it working immediately", async () => {
    await as(A, (tx) => tx.query("delete from public.access_tokens where token_hash = $1", [HASH_A]));
    await expectError(null, "select public.shortcut_context($1)", [HASH_A], /invalid token/);
  });
});
