/** Apple Watch Shortcut keys in embedded Postgres: only hashes stored, key-scoped session lookup, limits, sign-out. */
import { createHash } from "node:crypto";
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SESSION_A = "a5a5a5a5-a5a5-4a5a-8a5a-a5a5a5a5a5a5";
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const KEY_A = hash("fw_key_a");
const BLOB = "b".repeat(120);
const session = async (key: string) =>
  (await as(null, (tx) => tx.query<{ r: { deviceId: string; blob: string; timezone: string | null } }>("select public.watch_key_session($1) as r", [key]))).rows[0].r;

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  await db.query("insert into auth.sessions (id, user_id) values ($1, $2)", [SESSION_A, A]);
});

describe("Shortcut keys on watch devices", () => {
  it("a shortcut device needs a key hash and a blob; plain keys are refused", async () => {
    await expectError(A, "insert into public.watch_devices (name, session_id, kind) values ('Watch Shortcuts', gen_random_uuid(), 'shortcut')", [], /watch_devices_shortcut_key/);
    await expectError(A, "insert into public.watch_devices (name, session_id, kind, key_hash, token_blob) values ('x', gen_random_uuid(), 'shortcut', 'fw_plain', $1)", [BLOB], /check constraint/);
    await as(A, (tx) =>
      tx.query("insert into public.watch_devices (name, session_id, kind, key_hash, token_blob, timezone) values ('Watch Shortcuts', $1, 'shortcut', $2, $3, 'Asia/Kolkata')", [SESSION_A, KEY_A, BLOB]),
    );
    expect((await as(B, (tx) => tx.query("select id from public.watch_devices"))).rows).toHaveLength(0);
  });

  it("the key's session (encrypted blob and time zone) comes back for the key only, and is stored again after a refresh", async () => {
    expect(await session(KEY_A)).toMatchObject({ blob: BLOB, timezone: "Asia/Kolkata" });
    await expectError(null, "select public.watch_key_session($1)", [hash("other")], /invalid key/);
    await as(null, (tx) => tx.query("select public.watch_key_store($1, $2)", [KEY_A, "c".repeat(120)]));
    expect((await session(KEY_A)).blob).toBe("c".repeat(120));
    await expectError(null, "select public.watch_key_store($1, $2)", [hash("other"), BLOB], /invalid key/);
  });

  it("signed-in users can't call the key functions or change a key afterwards", async () => {
    await expectError(A, "select public.watch_key_session($1)", [KEY_A], /permission denied/);
    await expectError(A, "update public.watch_devices set token_blob = $1", [BLOB], /permission denied/);
    await expectError(A, "update public.watch_devices set key_hash = $1", [hash("x")], /permission denied/);
  });

  it("stops after 300 requests an hour", async () => {
    await db.query("update public.watch_devices set key_window_started = now(), key_window_uses = 300 where key_hash = $1", [KEY_A]);
    await expectError(null, "select public.watch_key_session($1)", [KEY_A], /rate limited/);
    await db.query("update public.watch_devices set key_window_started = now() - interval '2 hours' where key_hash = $1", [KEY_A]);
    expect((await session(KEY_A)).blob).toBeTruthy();
  });

  it("signing it out ends its session and the key stops working", async () => {
    const id = (await db.query<{ id: string }>("select id from public.watch_devices where key_hash = $1", [KEY_A])).rows[0].id;
    expect((await as(A, (tx) => tx.query<{ r: boolean }>("select public.watch_sign_out($1) as r", [id]))).rows[0].r).toBe(true);
    expect((await db.query("select 1 from auth.sessions where id = $1", [SESSION_A])).rows).toHaveLength(0);
    await expectError(null, "select public.watch_key_session($1)", [KEY_A], /invalid key/);
  });
});
