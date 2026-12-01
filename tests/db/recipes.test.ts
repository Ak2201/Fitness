/** Phase 8 recipes in embedded Postgres: owner-only, shape checks, and food_logs accepting recipe entries. */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ING = JSON.stringify([{ name: "Rice", quantity: 300 }]);
let recipeA = "";

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  recipeA = (await as(A, (tx) => tx.query<{ id: string }>("insert into public.recipes (name, servings, ingredients) values ('Dal rice', 4, $1) returning id", [ING]))).rows[0].id;
});

describe("recipes", () => {
  it("owner only", async () => {
    expect((await as(B, (tx) => tx.query("select 1 from public.recipes"))).rows).toHaveLength(0);
    expect((await as(null, (tx) => tx.query("select 1 from public.recipes"))).rows).toHaveLength(0);
    await as(B, (tx) => tx.query("update public.recipes set name = 'x' where id = $1", [recipeA]));
    await as(B, (tx) => tx.query("delete from public.recipes where id = $1", [recipeA]));
    expect((await db.query<{ name: string }>("select name from public.recipes where id = $1", [recipeA])).rows[0].name).toBe("Dal rice");
    await expectError(B, "insert into public.recipes (user_id, name, servings, ingredients) values ($1, 'x', 1, $2)", [A, ING], /row-level security/);
  });
  it("needs ingredients and sensible servings; names unique per user", async () => {
    await expectError(A, "insert into public.recipes (name, servings, ingredients) values ('E', 1, '[]')", [], /check constraint/);
    await expectError(A, "insert into public.recipes (name, servings, ingredients) values ('Z', 0, $1)", [ING], /check constraint/);
    await expectError(A, "insert into public.recipes (name, servings, ingredients) values ('dal RICE', 2, $1)", [ING], /duplicate key/);
  });
  it("food_logs accepts recipe entries (with the recipe's id as source_id)", async () => {
    await as(A, (tx) =>
      tx.query(
        `insert into public.food_logs (logged_on, meal, name, source, source_id, quantity, unit, unit_kcal, unit_protein, unit_carbs, unit_fat, calories, protein_g, carbs_g, fat_g)
         values ('2026-12-02', 'dinner', 'Dal rice', 'recipe', $1, 1.5, 'serving', 303, 14, 51, 4, 455, 21, 77, 6)`,
        [recipeA],
      ),
    );
    await expectError(
      A,
      `insert into public.food_logs (logged_on, meal, name, source, source_id, quantity, unit, unit_kcal, unit_protein, unit_carbs, unit_fat, calories, protein_g, carbs_g, fat_g)
       values ('2026-12-02', 'dinner', 'X', 'made_up', 'x', 1, 'serving', 1, 0, 0, 0, 1, 0, 0, 0)`,
      [],
      /check constraint/,
    );
  });
});
