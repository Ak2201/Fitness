import { beforeEach, describe, expect, it, vi } from "vitest";

type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let respond: (op: Op) => { data: unknown; error: { code: string } | null };
function fakeSupabase() {
  return {
    from(table: string) {
      const op: Op = { table, calls: [] };
      ops.push(op);
      const b: Record<string, unknown> = {};
      for (const m of ["select", "insert", "update", "delete", "eq", "in", "maybeSingle", "single"]) {
        b[m] = (...args: unknown[]) => {
          op.calls.push([m, args]);
          return b;
        };
      }
      b.then = (resolve: (v: unknown) => void) => resolve(respond(op));
      return b;
    },
  };
}
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fakeSupabase(), userId: "user-1" }) }));
vi.mock("@/lib/time/server", () => ({ getUserToday: async () => "2026-12-02" }));

const { saveRecipe, logRecipe } = await import("./actions");
const call = (op: Op | undefined, m: string) => op?.calls.find(([x]) => x === m)?.[1];
const find = (table: string, m: string) => ops.find((o) => o.table === table && call(o, m));
const ROTI = "1b4e28ba-2fa1-11d2-883f-0016d3cca427";
const RECIPE = "2c5ea4c0-4067-11e9-8bad-9b1deb4d3b7d";

const rice = { source: "usda", sourceId: "168878", name: "Rice, cooked", brand: null, note: null, unit: { label: "g", gramsPerUnit: 1, perUnit: { kcal: 1.3, protein: 0.027, carbs: 0.28, fat: 0.003 } }, quantity: 300 };

beforeEach(() => {
  ops.length = 0;
  respond = () => ({ data: { id: RECIPE }, error: null });
});

describe("saveRecipe", () => {
  it("stores ingredients with their per-unit snapshots; My foods values come from the database", async () => {
    respond = (op) =>
      op.table === "custom_foods"
        ? { data: [{ id: ROTI, name: "Roti", serving_label: "1 piece", grams_per_serving: null, kcal: 120, protein_g: 3, carbs_g: 18, fat_g: 3.5 }], error: null }
        : { data: { id: RECIPE }, error: null };
    const roti = { source: "custom", sourceId: ROTI, name: "Roti (edited)", brand: null, note: null, unit: { label: "1 piece", gramsPerUnit: null, perUnit: { kcal: 1, protein: 0, carbs: 0, fat: 0 } }, quantity: 4 };
    const r = await saveRecipe({ name: "Thali", servings: 2, ingredients: [rice, roti] });
    expect(r).toEqual({ ok: true, id: RECIPE });
    const row = call(find("recipes", "insert"), "insert")?.[0] as { name: string; servings: number; ingredients: { name: string; perUnit: { kcal: number } }[] };
    expect(row).toMatchObject({ name: "Thali", servings: 2 });
    expect(row.ingredients[1]).toMatchObject({ name: "Roti", perUnit: { kcal: 120 } });
    expect(row.ingredients[0]).toMatchObject({ name: "Rice, cooked", quantity: 300, gramsPerUnit: 1 });
  });

  it("rejects nutrition that can't be true for the weight", async () => {
    const fake = { ...rice, unit: { ...rice.unit, perUnit: { kcal: 50, protein: 0, carbs: 0, fat: 0 } } };
    expect((await saveRecipe({ name: "X", servings: 1, ingredients: [fake] })).ok).toBe(false);
    expect(find("recipes", "insert")).toBeUndefined();
  });

  it("explains a duplicate name and needs at least one ingredient", async () => {
    respond = () => ({ data: null, error: { code: "23505" } });
    expect(await saveRecipe({ name: "Dal", servings: 2, ingredients: [rice] })).toMatchObject({ ok: false, error: /already have a recipe called "Dal"/ });
    expect(await saveRecipe({ name: "Dal", servings: 2, ingredients: [] })).toMatchObject({ ok: false, error: /at least one ingredient/ });
  });
});

describe("logRecipe", () => {
  it("logs servings with the per-serving snapshot computed on the server", async () => {
    respond = (op) =>
      op.table === "recipes"
        ? { data: { id: RECIPE, name: "Rice bowl", servings: 2, ingredients: [{ name: "Rice", brand: null, note: null, source: "usda", sourceId: "168878", quantity: 300, unit: "g", gramsPerUnit: 1, perUnit: { kcal: 1.3, protein: 0.027, carbs: 0.28, fat: 0.003 } }] }, error: null }
        : { data: null, error: null };
    expect(await logRecipe({ id: RECIPE, date: "2026-12-02", meal: "lunch", servings: 1 })).toEqual({ ok: true });
    expect(call(find("food_logs", "insert"), "insert")?.[0]).toMatchObject({ source: "recipe", source_id: RECIPE, unit: "serving", quantity: 1, unit_kcal: 195, calories: 195, grams_per_unit: 150 });
  });
  it("validates the amount and date", async () => {
    expect((await logRecipe({ id: RECIPE, date: "2026-12-02", meal: "lunch", servings: 0 })).ok).toBe(false);
    expect((await logRecipe({ id: RECIPE, date: "2026-12-09", meal: "lunch", servings: 1 })).ok).toBe(false);
  });
});
