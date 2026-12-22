/** Phase 12 Apple Watch pairing in embedded Postgres: owner-only devices and codes, single-use claims, sign-out. */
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
const SESSION_B = "b5b5b5b5-b5b5-4b5b-8b5b-b5b5b5b5b5b5";
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const PAYLOAD = "x".repeat(80);
const IP = hash("203.0.113.9");

async function device(user: string, session: string, name = "Apple Watch"): Promise<string> {
  const r = await as(user, (tx) => tx.query<{ id: string }>("insert into public.watch_devices (name, session_id) values ($1, $2) returning id", [name, session]));
  return r.rows[0].id;
}
async function pairing(user: string, deviceId: string, code: string, minutes = 10) {
  await as(user, (tx) =>
    tx.query(`insert into public.watch_pairings (device_id, code_hash, payload, expires_at) values ($1, $2, $3, now() + ($4 || ' minutes')::interval)`, [
      deviceId,
      hash(code),
      PAYLOAD,
      String(minutes),
    ]),
  );
}
const claim = async (code: string, ip = IP) =>
  (await as(null, (tx) => tx.query<{ r: { deviceId: string; payload: string } | null }>("select public.watch_claim_pairing($1, $2) as r", [hash(code), ip]))).rows[0].r;

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  await db.query("insert into auth.sessions (id, user_id) values ($1, $2), ($3, $4)", [SESSION_A, A, SESSION_B, B]);
});

describe("watch_devices", () => {
  it("only the owner sees and renames their watches; nobody deletes one directly or changes its session", async () => {
    const id = await device(A, SESSION_A);
    expect((await as(A, (tx) => tx.query("select id from public.watch_devices"))).rows).toHaveLength(1);
    expect((await as(B, (tx) => tx.query("select id from public.watch_devices"))).rows).toHaveLength(0);
    expect((await as(null, (tx) => tx.query("select id from public.watch_devices"))).rows).toHaveLength(0);
    await as(A, (tx) => tx.query("update public.watch_devices set name = 'Gym watch' where id = $1", [id]));
    await as(B, (tx) => tx.query("update public.watch_devices set name = 'Hacked' where id = $1", [id]));
    expect((await db.query<{ name: string }>("select name from public.watch_devices where id = $1", [id])).rows[0].name).toBe("Gym watch");
    await expectError(A, "update public.watch_devices set session_id = $1", [SESSION_B], /permission denied/);
    await expectError(A, "delete from public.watch_devices", [], /permission denied/);
    await expectError(B, "insert into public.watch_devices (user_id, name, session_id) values ($1, 'x', gen_random_uuid())", [A], /row-level security/);
  });
});

describe("pairing codes", () => {
  it("can't be made for someone else's watch, and only hashes are stored", async () => {
    const id = (await db.query<{ id: string }>("select id from public.watch_devices where user_id = $1", [A])).rows[0].id;
    await expectError(B, "insert into public.watch_pairings (device_id, code_hash, payload, expires_at) values ($1, $2, $3, now() + interval '10 minutes')", [id, hash("X"), PAYLOAD], /row-level security/);
    await expectError(A, "insert into public.watch_pairings (device_id, code_hash, payload, expires_at) values ($1, 'K7P2-9QXM', $2, now() + interval '10 minutes')", [id, PAYLOAD], /check constraint/);
    await expectError(A, "insert into public.watch_pairings (device_id, code_hash, payload, expires_at) values ($1, $2, $3, now() + interval '1 day')", [id, hash("Y"), PAYLOAD], /check constraint/);
  });

  it("a code is claimed once, by anyone holding it, and marks the watch paired", async () => {
    const id = (await db.query<{ id: string }>("select id from public.watch_devices where user_id = $1", [A])).rows[0].id;
    await pairing(A, id, "K7P2-9QXM");
    expect((await as(B, (tx) => tx.query("select id from public.watch_pairings"))).rows).toHaveLength(0);
    expect(await claim("WRONG-CODE")).toBeNull();
    expect(await claim("K7P2-9QXM")).toEqual({ deviceId: id, payload: PAYLOAD });
    expect(await claim("K7P2-9QXM")).toBeNull();
    const d = await db.query<{ paired_at: string | null }>("select paired_at from public.watch_devices where id = $1", [id]);
    expect(d.rows[0].paired_at).not.toBeNull();
  });

  it("expired codes don't work", async () => {
    const id = await device(B, SESSION_B);
    await pairing(B, id, "OLD1-CODE", 10);
    await db.query("update public.watch_pairings set expires_at = now() - interval '1 second' where device_id = $1", [id]);
    expect(await claim("OLD1-CODE", hash("198.51.100.1"))).toBeNull();
    expect((await db.query("select 1 from public.watch_pairings where device_id = $1", [id])).rows).toHaveLength(0);
  });

  it("stops after 10 tries from one address in 10 minutes", async () => {
    const ip = hash("192.0.2.77");
    for (let i = 0; i < 10; i++) expect(await claim(`GUESS-${i}`, ip)).toBeNull();
    await expectError(null, "select public.watch_claim_pairing($1, $2)", [hash("GUESS-10"), ip], /rate limited/);
    expect(await claim("GUESS-11", hash("192.0.2.78"))).toBeNull(); // another address is unaffected
  });

  it("a correct code doesn't use up a try", async () => {
    const ip = hash("192.0.2.99");
    for (let i = 0; i < 9; i++) expect(await claim(`MISS-${i}`, ip)).toBeNull();
    const id = (await db.query<{ id: string }>("select id from public.watch_devices where user_id = $1", [A])).rows[0].id;
    for (const code of ["GOOD-AAA1", "GOOD-AAA2"]) {
      await db.query("delete from public.watch_pairings where device_id = $1", [id]);
      await pairing(A, id, code);
      expect(await claim(code, ip)).toMatchObject({ deviceId: id }); // still allowed: only 9 wrong so far
    }
    expect(await claim("MISS-9", ip)).toBeNull();
    await expectError(null, "select public.watch_claim_pairing($1, $2)", [hash("MISS-10"), ip], /rate limited/);
  });
});

describe("watch_sign_out", () => {
  it("only the owner can sign a watch out; it ends that watch's session", async () => {
    const idA = (await db.query<{ id: string }>("select id from public.watch_devices where user_id = $1", [A])).rows[0].id;
    expect((await as(B, (tx) => tx.query<{ r: boolean }>("select public.watch_sign_out($1) as r", [idA]))).rows[0].r).toBe(false);
    expect((await db.query("select 1 from auth.sessions where id = $1", [SESSION_A])).rows).toHaveLength(1);
    expect((await as(A, (tx) => tx.query<{ r: boolean }>("select public.watch_sign_out($1) as r", [idA]))).rows[0].r).toBe(true);
    expect((await db.query("select 1 from auth.sessions where id = $1", [SESSION_A])).rows).toHaveLength(0);
    expect((await db.query("select 1 from public.watch_devices where id = $1", [idA])).rows).toHaveLength(0);
    expect((await db.query("select 1 from auth.sessions where id = $1", [SESSION_B])).rows).toHaveLength(1);
  });

  it("anon can't call it", async () => {
    await expectError(null, "select public.watch_sign_out(gen_random_uuid())", [], /permission denied/);
  });
});
