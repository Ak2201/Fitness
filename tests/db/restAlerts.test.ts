/** Rest-over push in embedded Postgres: the app's upsert (restAlertRow) against the real rest_alerts checks and RLS. */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { restAlertRow } from "@/lib/rest-alerts/schedule";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const KEY = "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM";

const UPSERT =
  "insert into public.rest_alerts (user_id, created_at, due_at) values ($1, $2, $3) on conflict (user_id) do update set created_at = excluded.created_at, due_at = excluded.due_at";
const upsert = (userId: string, row: ReturnType<typeof restAlertRow>) => as(userId, (tx) => tx.query(UPSERT, [row.user_id, row.created_at, row.due_at]));
const at = (iso: string) => new Date(iso);

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  await as(A, (tx) =>
    tx.query("insert into public.push_subscriptions (endpoint, p256dh, auth) values ('https://push.example/a', $1, 'authsecret123456')", [KEY]),
  );
});
beforeEach(async () => {
  await db.query("delete from public.rest_alerts");
});

describe("rest alert upserts", () => {
  it("moving an alert much later still passes the 15-minute check because created_at moves too", async () => {
    await upsert(A, restAlertRow(A, 120, at("2026-12-22T10:00:00Z")));
    await upsert(A, restAlertRow(A, 600, at("2026-12-22T10:20:00Z"))); // 30 minutes after the first created_at
    const rows = (await db.query<{ due_at: Date }>("select due_at from public.rest_alerts")).rows;
    expect(rows).toHaveLength(1);
    expect(new Date(rows[0].due_at).toISOString()).toBe("2026-12-22T10:30:00.000Z");
  });

  it("an update that kept the old created_at would be rejected (why both are always set)", async () => {
    await upsert(A, restAlertRow(A, 120, at("2026-12-22T10:00:00Z")));
    await expectError(A, "update public.rest_alerts set due_at = '2026-12-22T10:30:00Z'", [], /check constraint/);
  });

  it("another user can't set, move or clear my alert", async () => {
    await upsert(A, restAlertRow(A, 120, at("2026-12-22T10:00:00Z")));
    await expectError(B, UPSERT, [A, "2026-12-22T10:00:00Z", "2026-12-22T10:01:00Z"], /row-level security/);
    await as(B, (tx) => tx.query("delete from public.rest_alerts where user_id = $1", [A]));
    expect((await db.query("select 1 from public.rest_alerts")).rows).toHaveLength(1);
  });

  it("the job takes only due alerts, once, with the owner's phones", async () => {
    await upsert(A, restAlertRow(A, 60, at("2026-12-22T10:00:00Z")));
    expect((await db.query("select * from private.take_due_rest_alerts('2026-12-22T10:00:30Z')")).rows).toEqual([]);
    const taken = (await db.query<{ endpoint: string }>("select endpoint from private.take_due_rest_alerts('2026-12-22T10:01:05Z')")).rows;
    expect(taken).toEqual([{ endpoint: "https://push.example/a" }]);
    expect((await db.query("select * from private.take_due_rest_alerts('2026-12-22T10:01:15Z')")).rows).toEqual([]);
  });
});

describe("rest alerts for one device (endpoint)", () => {
  const PHONE = "https://push.example/a";
  const LAPTOP = "https://push.example/a-laptop";
  const UPSERT_AT =
    "insert into public.rest_alerts (user_id, created_at, due_at, endpoint) values ($1, $2, $3, $4) on conflict (user_id) do update set created_at = excluded.created_at, due_at = excluded.due_at, endpoint = excluded.endpoint";
  const upsertAt = (userId: string, row: ReturnType<typeof restAlertRow>) =>
    as(userId, (tx) => tx.query(UPSERT_AT, [row.user_id, row.created_at, row.due_at, row.endpoint]));
  const take = async (iso: string) =>
    (await db.query<{ endpoint: string }>("select endpoint from private.take_due_rest_alerts($1) order by endpoint", [iso])).rows.map((r) => r.endpoint);

  beforeAll(async () => {
    await as(A, (tx) => tx.query("insert into public.push_subscriptions (endpoint, p256dh, auth) values ($1, $2, 'authsecret123456')", [LAPTOP, KEY]));
    await as(B, (tx) =>
      tx.query("insert into public.push_subscriptions (endpoint, p256dh, auth) values ('https://push.example/b', $1, 'authsecret123456')", [KEY]),
    );
  });

  it("with an endpoint, only that device gets the push", async () => {
    await upsertAt(A, restAlertRow(A, 60, at("2026-12-22T10:00:00Z"), PHONE));
    expect(await take("2026-12-22T10:01:05Z")).toEqual([PHONE]);
  });

  it("without an endpoint, every device of the owner gets it (never another user's)", async () => {
    await upsertAt(A, restAlertRow(A, 60, at("2026-12-22T10:00:00Z"), null));
    expect(await take("2026-12-22T10:01:05Z")).toEqual([PHONE, LAPTOP].sort());
  });

  it("an endpoint that is another user's subscription sends nothing to them", async () => {
    // The route refuses this; the join on user_id is the database's own guard.
    await upsertAt(A, restAlertRow(A, 60, at("2026-12-22T10:00:00Z"), "https://push.example/b"));
    expect(await take("2026-12-22T10:01:05Z")).toEqual([]);
    expect((await db.query("select 1 from public.rest_alerts")).rows).toHaveLength(0);
  });

  it("a later upsert from another device moves the alert there (still one row per user)", async () => {
    await upsertAt(A, restAlertRow(A, 60, at("2026-12-22T10:00:00Z"), PHONE));
    await upsertAt(A, restAlertRow(A, 60, at("2026-12-22T10:00:10Z"), LAPTOP));
    expect((await db.query("select 1 from public.rest_alerts")).rows).toHaveLength(1);
    expect(await take("2026-12-22T10:01:15Z")).toEqual([LAPTOP]);
  });

  it("rejects endpoints that aren't https or are over 1000 characters", async () => {
    await expectError(A, UPSERT_AT, [A, "2026-12-22T10:00:00Z", "2026-12-22T10:01:00Z", "http://push.example/a"], /check constraint/);
    await expectError(A, UPSERT_AT, [A, "2026-12-22T10:00:00Z", "2026-12-22T10:01:00Z", "https://push.example/" + "a".repeat(980)], /check constraint/);
  });
});
