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
      for (const m of ["select", "insert", "eq", "order", "maybeSingle"]) {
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
const { logMealPlan } = await import("./actions");
const RECIPE = "2c5ea4c0-4067-11e9-8bad-9b1deb4d3b7d";
const inserted = () => ops.find((o) => o.table === "food_logs" && o.calls.some(([m]) => m === "insert"))?.calls.find(([m]) => m === "insert")?.[1][0] as Record<string, unknown>[];

beforeEach(() => {
  ops.length = 0;
  respond = (op) => {
    if (op.table === "recipes")
      return { data: { id: RECIPE, name: "Curry", servings: 2, ingredients: [{ name: "Chicken", brand: null, note: null, source: "usda", sourceId: "1", quantity: 400, unit: "g", gramsPerUnit: 1, perUnit: { kcal: 2, protein: 0.25, carbs: 0, fat: 0.1 } }] }, error: null };
    if (op.table === "food_logs" && op.calls.some(([m]) => m === "select"))
      return { data: [{ name: "Oats", brand: null, note: null, source: "usda", source_id: "9", quantity: "50", unit: "g", grams_per_unit: "1", unit_kcal: "3.8", unit_protein: "0.13", unit_carbs: "0.67", unit_fat: "0.07" }], error: null };
    return { data: null, error: null };
  };
});

describe("logMealPlan", () => {
  it("re-reads each pick from the database and recomputes totals into the chosen meal", async () => {
    const r = await logMealPlan({
      date: "2026-12-02",
      picks: [
        { slot: "breakfast", kind: "past_meal", ref: "2026-11-30|breakfast", portion: 1, kcal: 1 },
        { slot: "dinner", kind: "recipe", ref: RECIPE, portion: 1.5 },
      ],
    });
    expect(r).toEqual({ ok: true, count: 2 });
    const rows = inserted();
    expect(rows[0]).toMatchObject({ meal: "breakfast", logged_on: "2026-12-02", name: "Oats", calories: 190 });
    expect(rows[1]).toMatchObject({ meal: "dinner", source: "recipe", quantity: 1.5, unit_kcal: 400, calories: 600 });
  });

  it("refuses odd portions, two picks for one meal, bad refs and far-off dates", async () => {
    const pick = { slot: "dinner", kind: "recipe", ref: RECIPE, portion: 1 };
    expect((await logMealPlan({ date: "2026-12-02", picks: [{ ...pick, portion: 1.3 }] })).ok).toBe(false);
    expect((await logMealPlan({ date: "2026-12-02", picks: [pick, pick] })).ok).toBe(false);
    expect((await logMealPlan({ date: "2026-12-02", picks: [{ ...pick, kind: "past_meal", ref: "'; drop table" }] })).ok).toBe(false);
    expect((await logMealPlan({ date: "2026-12-09", picks: [pick] })).ok).toBe(false);
    expect(inserted()).toBeUndefined();
  });

  it("explains when a picked meal is gone", async () => {
    respond = () => ({ data: null, error: null });
    expect(await logMealPlan({ date: "2026-12-02", picks: [{ slot: "lunch", kind: "saved_meal", ref: RECIPE, portion: 1 }] })).toMatchObject({ ok: false, error: /no longer exists/ });
  });
});
