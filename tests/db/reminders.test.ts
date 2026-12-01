/** Phase 8 reminders in embedded Postgres: owner-only tables, the due-reminder rules, and access to the job functions. */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const EP_A = "https://push.example/a-endpoint";
const KEY = "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM";
const SECRET = "s".repeat(40);

// 2026-12-01 is a Tuesday. 07:40 UTC = 13:10 in Asia/Kolkata (UTC+5:30).
const due = async (now: string) =>
  (await db.query<{ user_id: string; kind: string; endpoint: string }>("select user_id, kind, endpoint from private.due_reminders($1::timestamptz) order by kind", [now])).rows;

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  await as(A, (tx) => tx.query("insert into public.push_subscriptions (endpoint, p256dh, auth) values ($1, $2, 'authsecret123456')", [EP_A, KEY]));
  await as(A, (tx) =>
    tx.query("insert into public.reminder_settings (timezone, lunch_at, weigh_in_at, gym_at) values ('Asia/Kolkata', '13:00', '13:00', '13:00')"),
  );
  await as(A, (tx) => tx.query("insert into public.training_schedule (gym_days) values ('{2,4,6}')")); // Tue, Thu, Sat
});

beforeEach(async () => {
  await db.query("delete from public.reminder_log");
  await db.query("delete from public.food_logs");
  await db.query("delete from public.body_metrics");
  await db.query("delete from public.workout_logs");
});

describe("reminder tables are private to their owner", () => {
  it("push subscriptions and settings: owner only", async () => {
    expect((await as(B, (tx) => tx.query("select 1 from public.push_subscriptions"))).rows).toHaveLength(0);
    expect((await as(B, (tx) => tx.query("select 1 from public.reminder_settings"))).rows).toHaveLength(0);
    expect((await as(null, (tx) => tx.query("select 1 from public.push_subscriptions"))).rows).toHaveLength(0);
    expect((await as(A, (tx) => tx.query("select 1 from public.push_subscriptions"))).rows).toHaveLength(1);
    await expectError(B, "insert into public.reminder_settings (user_id, timezone) values ($1, 'UTC')", [A], /row-level security/);
  });

  it("users can read their reminder log but never write it", async () => {
    await expectError(A, "insert into public.reminder_log (user_id, kind, local_date) values ($1, 'lunch', '2026-12-01')", [A], /permission denied/);
  });

  it("reminder times must be between 04:00 and 23:00", async () => {
    await expectError(B, "insert into public.reminder_settings (timezone, dinner_at) values ('UTC', '23:30')", [], /check constraint/);
  });
});

describe("private.due_reminders", () => {
  it("sends what's due in the user's own time zone: lunch, weigh-in and gym (Tuesday is a gym day)", async () => {
    expect(await due("2026-12-01T07:40:00Z")).toEqual([
      { user_id: A, kind: "gym", endpoint: EP_A },
      { user_id: A, kind: "lunch", endpoint: EP_A },
      { user_id: A, kind: "weigh_in", endpoint: EP_A },
    ]);
  });

  it("each reminder goes out at most once a day", async () => {
    expect(await due("2026-12-01T07:40:00Z")).toHaveLength(3);
    expect(await due("2026-12-01T07:50:00Z")).toEqual([]);
  });

  it("only inside the 30 minutes after the chosen time", async () => {
    expect(await due("2026-12-01T07:20:00Z")).toEqual([]); // 12:50 local
    expect(await due("2026-12-01T08:05:00Z")).toEqual([]); // 13:35 local
  });

  it("skips what's already done: lunch logged, weighed in, workout done", async () => {
    await as(A, (tx) =>
      tx.query(`insert into public.food_logs (logged_on, meal, name, source, quantity, unit, unit_kcal, unit_protein, unit_carbs, unit_fat, calories, protein_g, carbs_g, fat_g)
                values ('2026-12-01', 'lunch', 'Rice', 'quick_add', 1, 'serving', 300, 5, 60, 1, 300, 5, 60, 1)`),
    );
    await as(A, (tx) => tx.query("insert into public.body_metrics (measured_on, weight_kg) values ('2026-12-01', 80)"));
    await as(A, (tx) => tx.query("insert into public.workout_logs (name, performed_on) values ('Upper A', '2026-12-01')"));
    expect(await due("2026-12-01T07:40:00Z")).toEqual([]);
  });

  it("no gym reminder on a day that isn't a gym day", async () => {
    // Wednesday 2026-12-02, 13:10 local
    expect((await due("2026-12-02T07:40:00Z")).map((r) => r.kind)).toEqual(["lunch", "weigh_in"]);
  });

  it("nobody without a phone subscribed, and unknown time zones are ignored", async () => {
    await as(B, (tx) => tx.query("insert into public.reminder_settings (timezone, lunch_at) values ('Not/AZone', '13:00')"));
    expect((await due("2026-12-01T07:40:00Z")).every((r) => r.user_id === A)).toBe(true);
  });
});

describe("job functions are locked down", () => {
  it("signed-in users and anon can't run the job internals", async () => {
    await expectError(A, "select * from private.due_reminders(now())", [], /permission denied/);
    await expectError(null, "select private.dispatch_reminders()", [], /permission denied/);
  });

  it("forgetting dead subscriptions needs the secret", async () => {
    await expectError(null, "select public.forget_push_subscriptions('wrong', array[$1])", [EP_A], /not allowed/);
    await expectError(A, "select public.forget_push_subscriptions('wrong', array[$1])", [EP_A], /permission denied/);
    await db.query("insert into vault.decrypted_secrets (name, decrypted_secret) values ('cron_secret', $1) on conflict (name) do update set decrypted_secret = excluded.decrypted_secret", [SECRET]);
    await db.query("insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://push.example/dead', $2, 'authsecret123456')", [B, KEY]);
    const r = await as(null, (tx) => tx.query<{ n: number }>("select public.forget_push_subscriptions($1, array['https://push.example/dead']) as n", [SECRET]));
    expect(r.rows[0].n).toBe(1);
  });

  it("dispatch does nothing without the Vault settings", async () => {
    await db.query("delete from vault.decrypted_secrets");
    await db.query("select private.dispatch_reminders()"); // no net.http_post call, no error
  });

  it("claiming a phone's subscription moves it to the signed-in user", async () => {
    await as(B, (tx) => tx.query("select public.claim_push_subscription($1, $2, 'authsecret654321')", [EP_A, KEY]));
    const owner = await db.query<{ user_id: string }>("select user_id from public.push_subscriptions where endpoint = $1", [EP_A]);
    expect(owner.rows[0].user_id).toBe(B);
    await as(A, (tx) => tx.query("select public.claim_push_subscription($1, $2, 'authsecret123456')", [EP_A, KEY]));
    await expectError(null, "select public.claim_push_subscription($1, $2, 'x')", [EP_A, KEY], /permission denied/);
  });
});
