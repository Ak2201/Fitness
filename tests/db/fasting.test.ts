/** Phase 13 fasting timer in embedded Postgres: owner-only rows, one running fast, sane bounds. */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
});

describe("fasting_logs", () => {
  it("owner only, one running fast at a time", async () => {
    await as(A, (tx) => tx.query("insert into public.fasting_logs (started_at, goal_hours) values (now() - interval '2 hours', 16)"));
    expect((await as(A, (tx) => tx.query("select id from public.fasting_logs"))).rows).toHaveLength(1);
    expect((await as(B, (tx) => tx.query("select id from public.fasting_logs"))).rows).toHaveLength(0);
    expect((await as(null, (tx) => tx.query("select id from public.fasting_logs"))).rows).toHaveLength(0);
    await expectError(A, "insert into public.fasting_logs (started_at, goal_hours) values (now(), 14)", [], /fasting_logs_one_open/);
    await expectError(B, "insert into public.fasting_logs (user_id, started_at, goal_hours) values ($1, now(), 14)", [A], /row-level security/);
    await as(B, (tx) => tx.query("update public.fasting_logs set ended_at = now()"));
    await as(B, (tx) => tx.query("delete from public.fasting_logs"));
    expect((await db.query("select ended_at from public.fasting_logs where user_id = $1", [A])).rows).toEqual([{ ended_at: null }]);
  });

  it("ending it frees the slot; impossible times and goals are refused", async () => {
    await as(A, (tx) => tx.query("update public.fasting_logs set ended_at = now() where ended_at is null"));
    await as(A, (tx) => tx.query("insert into public.fasting_logs (started_at, goal_hours) values (now(), 18)"));
    await expectError(A, "update public.fasting_logs set ended_at = started_at - interval '1 hour' where ended_at is null", [], /check constraint/);
    await expectError(A, "update public.fasting_logs set ended_at = started_at + interval '8 days' where ended_at is null", [], /check constraint/);
    await expectError(A, "insert into public.fasting_logs (started_at, ended_at, goal_hours) values (now() - interval '1 day', now() - interval '2 hours', 500)", [], /check constraint/);
    await expectError(A, "insert into public.fasting_logs (started_at, ended_at, goal_hours) values (now() + interval '1 day', now() + interval '2 days', 16)", [], /check constraint/);
  });
});
