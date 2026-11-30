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
      for (const m of ["select", "insert", "update", "delete", "eq", "maybeSingle", "single"]) {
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
vi.mock("@/lib/time/server", () => ({ getUserToday: async () => "2026-12-01" }));

const actions = await import("./actions");

const call = (op: Op | undefined, m: string) => op?.calls.find(([x]) => x === m)?.[1];
const find = (table: string, m: string) => ops.find((o) => o.table === table && call(o, m));
const ENTRY = "1b4e28ba-2fa1-11d2-883f-0016d3cca427";

const dalInput = {
  date: "2026-12-01",
  meal: "lunch",
  source: "usda",
  sourceId: "2707427",
  name: "Dal",
  brand: null,
  note: null,
  unit: { label: "1 cup (240 g)", gramsPerUnit: 240, perUnit: { kcal: 348, protein: 20.64, carbs: 46.08, fat: 10.32 } },
  quantity: 1.5,
};

beforeEach(() => {
  ops.length = 0;
  respond = () => ({ data: null, error: null });
});

describe("logFood", () => {
  it("computes totals on the server and stores the per-unit snapshot and a server-built link", async () => {
    const r = await actions.logFood({ ...dalInput, calories: 1, protein_g: 999, source_url: "https://evil.example" });
    expect(r).toEqual({ ok: true });
    expect(call(find("food_logs", "insert"), "insert")?.[0]).toEqual({
      user_id: "user-1",
      logged_on: "2026-12-01",
      meal: "lunch",
      name: "Dal",
      brand: null,
      note: null,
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
    });
  });

  it("uses My foods values from the database, not from the browser", async () => {
    respond = (op) =>
      op.table === "custom_foods"
        ? { data: { id: ENTRY, name: "Roti", serving_label: "1 piece", grams_per_serving: null, kcal: 120, protein_g: 3, carbs_g: 18, fat_g: 3.5 }, error: null }
        : { data: null, error: null };
    const r = await actions.logFood({
      ...dalInput,
      source: "custom",
      sourceId: ENTRY,
      name: "Roti (edited in devtools)",
      unit: { label: "1 piece", gramsPerUnit: null, perUnit: { kcal: 1, protein: 0, carbs: 0, fat: 0 } },
      quantity: 2,
    });
    expect(r).toEqual({ ok: true });
    expect(call(find("food_logs", "insert"), "insert")?.[0]).toMatchObject({
      name: "Roti",
      source_url: null,
      unit_kcal: 120,
      calories: 240,
      protein_g: 6,
    });
  });

  it("refuses a My foods entry that no longer exists", async () => {
    const r = await actions.logFood({ ...dalInput, source: "custom", sourceId: ENTRY, unit: { label: "1 piece", gramsPerUnit: null, perUnit: { kcal: 1, protein: 0, carbs: 0, fat: 0 } } });
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/no longer/) });
    expect(find("food_logs", "insert")).toBeUndefined();
  });

  it("returns field errors and writes nothing for bad input", async () => {
    const r = await actions.logFood({ ...dalInput, quantity: 0, meal: "brunch" });
    expect(r).toMatchObject({ ok: false, fieldErrors: { quantity: expect.any(String), meal: expect.any(String) } });
    expect(ops).toHaveLength(0);
  });

  it("logs only an error code on failure (no food details)", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    respond = () => ({ data: null, error: { code: "23514" } });
    const r = await actions.logFood(dalInput);
    expect(r).toEqual({ ok: false, error: "Couldn't save that. Please try again." });
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).toContain("23514");
    expect(logged).not.toMatch(/Dal|348|lunch/);
    spy.mockRestore();
  });
});

describe("quickAdd", () => {
  it("logs calories with optional macros", async () => {
    expect(await actions.quickAdd({ date: "2026-12-01", meal: "snack", name: "Chai", kcal: 90, protein: 3 })).toEqual({ ok: true });
    expect(call(find("food_logs", "insert"), "insert")?.[0]).toMatchObject({
      name: "Chai",
      source: "quick_add",
      source_id: null,
      quantity: 1,
      unit: "serving",
      calories: 90,
      protein_g: 3,
      carbs_g: 0,
      fat_g: 0,
    });
  });
});

describe("updateEntryQuantity", () => {
  it("recalculates from the stored snapshot", async () => {
    respond = (op) =>
      call(op, "maybeSingle") ? { data: { unit_kcal: 348, unit_protein: 20.64, unit_carbs: 46.08, unit_fat: 10.32 }, error: null } : { data: null, error: null };
    expect(await actions.updateEntryQuantity({ id: ENTRY, quantity: 2 })).toEqual({ ok: true });
    expect(call(find("food_logs", "update"), "update")?.[0]).toEqual({ quantity: 2, calories: 696, protein_g: 41.3, carbs_g: 92.2, fat_g: 20.6 });
  });

  it("reports a missing entry (e.g. another user's id, hidden by RLS)", async () => {
    expect(await actions.updateEntryQuantity({ id: ENTRY, quantity: 2 })).toMatchObject({ ok: false, error: expect.stringMatching(/no longer exists/) });
    expect(find("food_logs", "update")).toBeUndefined();
  });
});

describe("deleteEntry", () => {
  it("deletes by id and validates the id", async () => {
    expect(await actions.deleteEntry({ id: ENTRY })).toEqual({ ok: true });
    expect(call(find("food_logs", "delete"), "eq")).toEqual(["id", ENTRY]);
    expect(await actions.deleteEntry({ id: "nope" })).toMatchObject({ ok: false });
  });
});

describe("custom foods", () => {
  const roti = { name: "Roti", servingLabel: "1 piece", gramsPerServing: null, kcal: 120, protein: 3, carbs: 18, fat: 3.5 };

  it("creates a food", async () => {
    respond = () => ({ data: { id: ENTRY }, error: null });
    expect(await actions.createCustomFood(roti)).toEqual({ ok: true, id: ENTRY });
    expect(call(find("custom_foods", "insert"), "insert")?.[0]).toEqual({
      user_id: "user-1",
      name: "Roti",
      serving_label: "1 piece",
      grams_per_serving: null,
      kcal: 120,
      protein_g: 3,
      carbs_g: 18,
      fat_g: 3.5,
    });
  });

  it("explains a duplicate name", async () => {
    respond = () => ({ data: null, error: { code: "23505" } });
    expect(await actions.createCustomFood(roti)).toMatchObject({ ok: false, fieldErrors: { name: "Already in My foods" } });
  });
});
