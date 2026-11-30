/** Phase 3 tables in embedded Postgres: food_logs and custom_foods (RLS, constraints, triggers). */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const LOG_COLS = [
  "logged_on",
  "meal",
  "name",
  "source",
  "source_id",
  "source_url",
  "quantity",
  "unit",
  "grams_per_unit",
  "unit_kcal",
  "unit_protein",
  "unit_carbs",
  "unit_fat",
  "calories",
  "protein_g",
  "carbs_g",
  "fat_g",
] as const;

function logValues(o: Partial<Record<(typeof LOG_COLS)[number], unknown>> = {}): unknown[] {
  const base: Record<string, unknown> = {
    logged_on: "2026-12-01",
    meal: "lunch",
    name: "Dal",
    source: "usda",
    source_id: "2707427",
    source_url: "https://fdc.nal.usda.gov/food-details/2707427/nutrients",
    quantity: 1.5,
    unit: "1 cup (240 g)",
    grams_per_unit: 240,
    unit_kcal: 348,
    unit_protein: 20.64,
    unit_carbs: 46.08,
    unit_fat: 10.32,
    calories: 522,
    protein_g: 31,
    carbs_g: 69.1,
    fat_g: 15.5,
    ...o,
  };
  return LOG_COLS.map((c) => base[c]);
}
const INSERT_LOG = `insert into public.food_logs (${LOG_COLS.join(", ")}) values (${LOG_COLS.map((_, i) => `$${i + 1}`).join(", ")}) returning id`;

let logA = "";
let foodA = "";

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  logA = (await as(A, (tx) => tx.query<{ id: string }>(INSERT_LOG, logValues()))).rows[0].id;
  foodA = (
    await as(A, (tx) =>
      tx.query<{ id: string }>(
        "insert into public.custom_foods (name, serving_label, kcal, protein_g, carbs_g, fat_g) values ('Roti', '1 piece', 120, 3, 18, 3.5) returning id",
      ),
    )
  ).rows[0].id;
});

describe("food_logs", () => {
  it("stores the entry for its owner (user_id defaults to the caller)", async () => {
    const { rows } = await as(A, (tx) => tx.query<{ user_id: string; calories: string }>("select user_id, calories from public.food_logs"));
    expect(rows).toEqual([{ user_id: A, calories: "522.0" }]);
  });

  it("quick add needs no source id; other sources do", async () => {
    await as(A, (tx) =>
      tx.query(INSERT_LOG, logValues({ source: "quick_add", source_id: null, source_url: null, name: "Quick add", unit: "serving", grams_per_unit: null })),
    );
    await expectError(A, INSERT_LOG, logValues({ source: "quick_add" }), /check constraint/);
    await expectError(A, INSERT_LOG, logValues({ source_id: null }), /check constraint/);
  });

  it("only allows links to USDA or Open Food Facts", async () => {
    await expectError(A, INSERT_LOG, logValues({ source_url: "javascript:alert(1)" }), /check constraint/);
    await expectError(A, INSERT_LOG, logValues({ source_url: "https://evil.example/x" }), /check constraint/);
  });

  it.each([
    ["unknown meal", { meal: "brunch" }],
    ["unknown source", { source: "magic" }],
    ["zero quantity", { quantity: 0 }],
    ["negative calories", { calories: -1 }],
    ["over 10,000 kcal", { calories: 10001 }],
    ["negative per-unit value", { unit_fat: -0.1 }],
  ])("rejects %s", async (_label, o) => {
    await expectError(A, INSERT_LOG, logValues(o), /check constraint/);
  });

  it("updated_at moves on edit", async () => {
    const before = (await db.query<{ updated_at: Date }>("select updated_at from public.food_logs where id = $1", [logA])).rows[0];
    await new Promise((r) => setTimeout(r, 5));
    await as(A, (tx) => tx.query("update public.food_logs set quantity = 2, calories = 696 where id = $1", [logA]));
    const after = (await db.query<{ updated_at: Date }>("select updated_at from public.food_logs where id = $1", [logA])).rows[0];
    expect(after.updated_at.getTime()).toBeGreaterThan(before.updated_at.getTime());
  });
});

describe("custom_foods", () => {
  it("names are unique per user, case-insensitively", async () => {
    await expectError(
      A,
      "insert into public.custom_foods (name, serving_label, kcal, protein_g, carbs_g, fat_g) values ('ROTI', '1 piece', 100, 3, 18, 3)",
      [],
      /duplicate key/,
    );
    // B can have their own "Roti"
    await as(B, (tx) =>
      tx.query("insert into public.custom_foods (name, serving_label, kcal, protein_g, carbs_g, fat_g) values ('Roti', '1 piece', 110, 3, 17, 3)"),
    );
  });

  it("rejects out-of-range values", async () => {
    await expectError(
      A,
      "insert into public.custom_foods (name, serving_label, grams_per_serving, kcal, protein_g, carbs_g, fat_g) values ('X', '1', 0, 1, 0, 0, 0)",
      [],
      /check constraint/,
    );
  });
});

describe("isolation", () => {
  it("B can't read, change or delete A's food logs or foods", async () => {
    const seen = await as(B, async (tx) => [
      (await tx.query("select 1 from public.food_logs")).rows.length,
      (await tx.query("select 1 from public.custom_foods where user_id = $1", [A])).rows.length,
      (await tx.query("update public.food_logs set calories = 1 where id = $1 returning id", [logA])).rows.length,
      (await tx.query("delete from public.custom_foods where id = $1 returning id", [foodA])).rows.length,
    ]);
    expect(seen).toEqual([0, 0, 0, 0]);
  });

  it("B can't insert a log owned by A", async () => {
    await expectError(B, `insert into public.food_logs (user_id, ${LOG_COLS.join(", ")}) values ($18, ${LOG_COLS.map((_, i) => `$${i + 1}`).join(", ")})`, [...logValues(), A], /row-level security/);
  });

  it("signed-out users see nothing", async () => {
    const seen = await as(null, async (tx) => [
      (await tx.query("select 1 from public.food_logs")).rows.length,
      (await tx.query("select 1 from public.custom_foods")).rows.length,
    ]);
    expect(seen).toEqual([0, 0]);
  });

  it("deleting a custom food keeps the history that used it", async () => {
    await as(A, (tx) =>
      tx.query(INSERT_LOG, logValues({ source: "custom", source_id: foodA, source_url: null, name: "Roti", unit: "1 piece", grams_per_unit: null })),
    );
    await as(A, (tx) => tx.query("delete from public.custom_foods where id = $1", [foodA]));
    const { rows } = await as(A, (tx) => tx.query("select name from public.food_logs where source = 'custom'"));
    expect(rows).toEqual([{ name: "Roti" }]);
  });
});
