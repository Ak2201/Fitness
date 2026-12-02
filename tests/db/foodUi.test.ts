/** Phase 11 food screens in embedded Postgres: five meal slots, extra nutrients, built-in foods and water. */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const food = (meal: string, source = "quick_add", sourceId: string | null = null) =>
  `insert into public.food_logs (logged_on, meal, name, source, source_id, quantity, unit, unit_kcal, unit_protein, unit_carbs, unit_fat, calories, protein_g, carbs_g, fat_g, unit_fiber_g, unit_sugar_g, unit_sodium_mg)
   values ('2026-12-02', '${meal}', 'Roti', '${source}', ${sourceId === null ? "null" : `'${sourceId}'`}, 2, 'roti', 120, 3, 20, 3, 240, 6, 40, 6, 2.5, 0.4, 150) returning meal`;

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
});

describe("meal slots", () => {
  it("accepts the five slots and stores fibre, sugar and sodium", async () => {
    for (const m of ["breakfast", "morning_snack", "lunch", "evening_snack", "dinner"]) {
      expect((await as(A, (tx) => tx.query<{ meal: string }>(food(m)))).rows[0].meal).toBe(m);
    }
  });
  it('"snack" from older clients (Shortcuts) becomes the evening snack', async () => {
    expect((await as(A, (tx) => tx.query<{ meal: string }>(food("snack")))).rows[0].meal).toBe("evening_snack");
  });
  it("rejects anything else", async () => {
    await expectError(A, food("brunch"), [], /check constraint/);
  });
  it("built-in foods need their id", async () => {
    expect((await as(A, (tx) => tx.query<{ meal: string }>(food("lunch", "builtin", "roti")))).rows).toHaveLength(1);
    await expectError(A, food("lunch", "builtin", null), [], /check constraint/);
  });
});

describe("water_logs", () => {
  it("owner only, in a believable range", async () => {
    await as(A, (tx) => tx.query("insert into public.water_logs (logged_on, ml) values ('2026-12-02', 250)"));
    expect((await as(A, (tx) => tx.query("select 1 from public.water_logs"))).rows).toHaveLength(1);
    expect((await as(B, (tx) => tx.query("select 1 from public.water_logs"))).rows).toHaveLength(0);
    expect((await as(null, (tx) => tx.query("select 1 from public.water_logs"))).rows).toHaveLength(0);
    await expectError(B, "insert into public.water_logs (user_id, logged_on, ml) values ($1, '2026-12-02', 250)", [A], /row-level security/);
    await expectError(A, "insert into public.water_logs (logged_on, ml) values ('2026-12-02', 5000)", [], /check constraint/);
    await as(B, (tx) => tx.query("delete from public.water_logs"));
    expect((await as(A, (tx) => tx.query("select 1 from public.water_logs"))).rows).toHaveLength(1);
  });
  it("the water goal lives on the profile with a sensible default", async () => {
    const r = await as(A, (tx) => tx.query<{ water_goal_ml: number }>("select water_goal_ml from public.profiles where id = $1", [A]));
    expect(r.rows[0]?.water_goal_ml).toBe(2500);
  });
});
