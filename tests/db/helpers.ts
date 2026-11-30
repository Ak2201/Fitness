import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { expect } from "vitest";

const ROOT = process.cwd();

/** Fresh embedded Postgres with the Supabase stand-in and every migration applied in order. */
export async function createDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(readFileSync(join(ROOT, "tests/db/supabase-stub.sql"), "utf8"));
  const dir = join(ROOT, "supabase/migrations");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(dir, file), "utf8"));
  }
  return db;
}

/** Run `fn` as an API request: role `authenticated` with JWT sub = userId, or `anon` when null. */
export function asUser(db: PGlite) {
  return async function as<T>(userId: string | null, fn: (tx: Transaction) => Promise<T>): Promise<T> {
    return db.transaction(async (tx) => {
      await tx.exec(`set local role ${userId ? "authenticated" : "anon"}`);
      await tx.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify(userId ? { sub: userId, role: "authenticated" } : { role: "anon" }),
      ]);
      return fn(tx);
    });
  };
}

/** Expect a statement to fail; runs in its own transaction so the failure doesn't poison others. */
export function expectErrorFor(db: PGlite) {
  const as = asUser(db);
  return async function expectError(userId: string | null, sql: string, params: unknown[] = [], match?: RegExp) {
    let error: unknown = null;
    try {
      await as(userId, (tx) => tx.query(sql, params));
    } catch (e) {
      error = e;
    }
    expect(error, `expected failure: ${sql}`).not.toBeNull();
    if (match) expect(String((error as Error).message)).toMatch(match);
  };
}
