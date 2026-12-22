/** Phase 16 schema in embedded Postgres: rest alerts, place/Health/Strava columns, Strava connections, read API, exercise images. */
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

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  await as(A, (tx) => tx.query("insert into public.access_tokens (name, token_hash, prefix) values ('w', $1, 'fp_aaa'), ('r', $2, 'fp_bbb')", [hash("write"), hash("read")]));
  await db.query("update public.access_tokens set can_read = true where token_hash = $1", [hash("read")]);
});

describe("rest alerts", () => {
  it("one per user, owner only, due within 15 minutes; due alerts are taken once", async () => {
    await as(A, (tx) => tx.query("insert into public.rest_alerts (due_at) values (now() + interval '90 seconds')"));
    await expectError(A, "insert into public.rest_alerts (due_at) values (now() + interval '2 minutes')", [], /duplicate key|unique/);
    await expectError(B, "insert into public.rest_alerts (user_id, due_at) values ($1, now() + interval '1 minute')", [A], /row-level security/);
    await expectError(B, "insert into public.rest_alerts (due_at) values (now() + interval '1 hour')", [], /check constraint/);
    expect((await as(B, (tx) => tx.query("select 1 from public.rest_alerts"))).rows).toHaveLength(0);
    await db.query("insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://push.example/a', 'k', 'a')", [A]).catch(() => null);
    const taken = await db.query("select * from private.take_due_rest_alerts(now() + interval '5 minutes')");
    expect(taken.rows.length).toBeLessThanOrEqual(1);
    expect((await db.query("select 1 from public.rest_alerts")).rows).toHaveLength(0);
  });
});

describe("workouts, Health save and the read API", () => {
  it("pending Health saves are the token owner's recent web workouts; marking saves them once", async () => {
    const w = (await as(A, (tx) => tx.query<{ id: string }>(
      "insert into public.workout_logs (name, performed_on, started_at, finished_at, place) values ('Push', current_date, now() - interval '1 hour', now() - interval '5 minutes', 'Home gym') returning id"))).rows[0].id;
    await as(A, (tx) => tx.query("insert into public.workout_logs (name, performed_on, started_at, finished_at, logged_from) values ('Watch', current_date - 1, now() - interval '1 day', now() - interval '23 hours', 'watch')"));
    await expectError(A, "update public.workout_logs set place = '' where id = $1", [w], /check constraint/);
    const pending = (await as(null, (tx) => tx.query<{ r: { id: string }[] }>("select public.shortcut_health_pending($1) as r", [hash("write")]))).rows[0].r;
    expect(pending.map((p) => p.id)).toEqual([w]);
    expect((await as(null, (tx) => tx.query<{ n: number }>("select public.shortcut_health_mark_saved($1, $2) as n", [hash("write"), [w]]))).rows[0].n).toBe(1);
    expect((await as(null, (tx) => tx.query<{ r: unknown[] }>("select public.shortcut_health_pending($1) as r", [hash("write")]))).rows[0].r).toEqual([]);
  });

  it("only read tokens can read, within a year's range", async () => {
    await expectError(null, "select public.api_read($1, 'workouts', current_date - 7, current_date)", [hash("write")], /cannot read/);
    const r = (await as(null, (tx) => tx.query<{ r: { name: string; place: string }[] }>("select public.api_read($1, 'workouts', current_date - 7, current_date) as r", [hash("read")]))).rows[0].r;
    expect(r.map((x) => x.name)).toContain("Push");
    expect(JSON.stringify(r)).not.toContain(A);
    await expectError(null, "select public.api_read($1, 'workouts', current_date - 400, current_date)", [hash("read")], /range/);
    await expectError(null, "select public.api_read($1, 'secrets', current_date - 1, current_date)", [hash("read")], /unknown kind/);
  });
});

describe("Strava connections and exercise images", () => {
  it("connections are owner only; images only on your own exercises, in your own folder", async () => {
    await as(A, (tx) => tx.query("insert into public.strava_connections (athlete_id, token_blob, expires_at, scope) values (1, $1, now() + interval '6 hours', 'activity:write')", ["x".repeat(40)]));
    expect((await as(B, (tx) => tx.query("select 1 from public.strava_connections"))).rows).toHaveLength(0);
    await expectError(B, "insert into public.strava_connections (user_id, athlete_id, token_blob, expires_at, scope) values ($1, 2, $2, now(), 'read')", [A, "y".repeat(40)], /row-level security/);
    let blocked = false;
    try {
      await db.query("update public.exercises set image_path = $1 where slug = 'barbell-bench-press'", [`${A}/exercises/x.jpg`]);
    } catch (e) {
      blocked = /exercises_image_custom_only/.test(String(e));
    }
    expect(blocked).toBe(true);
  });
});

describe("Phase 16 follow-ups", () => {
  it("token-only functions can't be called by signed-in sessions", async () => {
    for (const fn of ["shortcut_health_pending(text)", "shortcut_health_mark_saved(text, uuid[])", "api_read(text, text, date, date)"]) {
      const r = await db.query<{ ok: boolean }>(`select has_function_privilege('authenticated', 'public.${fn}', 'execute') as ok`);
      expect(r.rows[0].ok, fn).toBe(false);
    }
  });

  it("Strava activities need a strava- id; manual entries never have one", async () => {
    await as(A, (tx) => tx.query("insert into public.activity_logs (performed_on, type, duration_min, calories, source, external_id) values (current_date, 'running', 30, 300, 'strava', 'strava-123')"));
    await expectError(A, "insert into public.activity_logs (performed_on, type, duration_min, calories, source, external_id) values (current_date, 'running', 30, 300, 'strava', 'ah-0123456789abcdef')", [], /check constraint/);
    await expectError(A, "insert into public.activity_logs (performed_on, type, duration_min, calories, source) values (current_date, 'running', 30, 300, 'strava')", [], /check constraint/);
    await expectError(A, "insert into public.activity_logs (performed_on, type, duration_min, calories, source, external_id) values (current_date, 'running', 30, 300, 'manual', 'strava-9')", [], /check constraint/);
  });
});
