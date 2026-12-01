/** Phase 8 "Delete my account": everything of the caller goes, nothing of anyone else. */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

async function seed(user: string) {
  await as(user, async (tx) => {
    await tx.query("insert into public.body_metrics (measured_on, weight_kg) values ('2026-12-01', 80)");
    await tx.query("insert into public.body_measurements (measured_on, waist_cm) values ('2026-12-01', 88)");
    await tx.query(`insert into public.food_logs (logged_on, meal, name, source, quantity, unit, unit_kcal, unit_protein, unit_carbs, unit_fat, calories, protein_g, carbs_g, fat_g)
                    values ('2026-12-01', 'lunch', 'Rice', 'quick_add', 1, 'serving', 300, 5, 60, 1, 300, 5, 60, 1)`);
    await tx.query("insert into public.saved_meals (name, items) values ('M', '[{\"x\":1}]')");
    await tx.query("insert into public.workout_logs (name, performed_on) values ('Upper A', '2026-12-01')");
    await tx.query("insert into public.reminder_settings (timezone, lunch_at) values ('UTC', '13:00')");
    await tx.query("insert into public.training_schedule (gym_days) values ('{1,3,5}')");
    await tx.query("insert into public.ai_usage (feature) values ('coach')");
  });
}

/** Rows owned by `user` across every public table that has a user_id column. */
async function ownedRows(user: string): Promise<Record<string, number>> {
  const tables = await db.query<{ table_name: string }>(
    "select table_name from information_schema.columns where table_schema = 'public' and column_name = 'user_id' order by 1",
  );
  const out: Record<string, number> = {};
  for (const { table_name } of tables.rows) {
    const r = await db.query<{ n: number }>(`select count(*)::int as n from public.${table_name} where user_id = $1`, [user]);
    if (r.rows[0].n) out[table_name] = r.rows[0].n;
  }
  const p = await db.query<{ n: number }>("select count(*)::int as n from public.profiles where id = $1", [user]);
  if (p.rows[0].n) out.profiles = p.rows[0].n;
  return out;
}

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  await seed(A);
  await seed(B);
});

describe("delete_my_account", () => {
  it("anon can't call it", async () => {
    await expectError(null, "select public.delete_my_account()", [], /permission denied/);
  });

  it("removes the caller and every row they own, and leaves other users untouched", async () => {
    const before = await ownedRows(A);
    expect(Object.keys(before).length).toBeGreaterThanOrEqual(8);
    const bBefore = await ownedRows(B);

    await as(A, (tx) => tx.query("select public.delete_my_account()"));

    expect(await ownedRows(A)).toEqual({});
    expect((await db.query("select 1 from auth.users where id = $1", [A])).rows).toHaveLength(0);
    expect(await ownedRows(B)).toEqual(bBefore);
  });
});
