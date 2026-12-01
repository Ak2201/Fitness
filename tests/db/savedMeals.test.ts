/** Phase 8 saved meals in embedded Postgres: owner-only access and shape checks. */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const items = JSON.stringify([{ name: "Oats", quantity: 50, unit: "g" }]);
let mealA = "";

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  mealA = (await as(A, (tx) => tx.query<{ id: string }>("insert into public.saved_meals (name, items) values ('My breakfast', $1) returning id", [items]))).rows[0].id;
});

describe("saved_meals", () => {
  it("only the owner can see, change or delete a saved meal", async () => {
    expect((await as(A, (tx) => tx.query("select 1 from public.saved_meals"))).rows).toHaveLength(1);
    expect((await as(B, (tx) => tx.query("select 1 from public.saved_meals"))).rows).toHaveLength(0);
    expect((await as(null, (tx) => tx.query("select 1 from public.saved_meals"))).rows).toHaveLength(0);
    await as(B, (tx) => tx.query("update public.saved_meals set name = 'Hacked' where id = $1", [mealA]));
    await as(B, (tx) => tx.query("delete from public.saved_meals where id = $1", [mealA]));
    const r = await db.query<{ name: string }>("select name from public.saved_meals where id = $1", [mealA]);
    expect(r.rows[0].name).toBe("My breakfast");
  });

  it("can't be created for someone else", async () => {
    await expectError(B, "insert into public.saved_meals (user_id, name, items) values ($1, 'x', $2)", [A, items], /row-level security/);
  });

  it("names are unique per user (any case) but two users can use the same name", async () => {
    await expectError(A, "insert into public.saved_meals (name, items) values ('my BREAKFAST', $1)", [items], /duplicate key/);
    await as(B, (tx) => tx.query("insert into public.saved_meals (name, items) values ('My breakfast', $1)", [items]));
  });

  it("needs at least one item, as an array", async () => {
    await expectError(A, "insert into public.saved_meals (name, items) values ('Empty', '[]')", [], /check constraint/);
    await expectError(A, "insert into public.saved_meals (name, items) values ('Obj', '{}')", [], /check constraint/);
  });
});
