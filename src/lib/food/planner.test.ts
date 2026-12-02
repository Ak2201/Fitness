import { describe, expect, it } from "vitest";
import { buildMealPlan, pastMealCandidates, recipeSlots, savedMealSlots, type Candidate } from "./planner";

const c = (key: string, slots: Candidate["slots"], kcal: number, protein: number, portions = [1]): Candidate => ({
  key,
  kind: "saved_meal",
  ref: key,
  name: key,
  slots,
  per: { kcal, protein, carbs: 0, fat: 0 },
  portions,
});

const candidates = [
  c("oats", ["breakfast"], 400, 20),
  c("eggs", ["breakfast"], 350, 25),
  c("dal-rice", ["lunch", "dinner"], 600, 25, [0.5, 1, 1.5, 2]),
  c("chicken-curry", ["lunch", "dinner"], 550, 45, [0.5, 1, 1.5, 2]),
  c("paneer-wrap", ["lunch", "dinner"], 650, 30),
  c("yogurt", ["evening_snack"], 150, 15),
  c("nuts", ["evening_snack"], 250, 8),
];

describe("buildMealPlan", () => {
  it("fills each meal and lands within 5% of calories with protein met", () => {
    const p = buildMealPlan({ targetKcal: 2100, targetProtein: 130, dayTargetKcal: 2100, slots: ["breakfast", "lunch", "dinner", "evening_snack"], candidates })!;
    expect(p.picks.map((x) => x.slot)).toEqual(expect.arrayContaining(["breakfast", "lunch", "dinner"]));
    expect(Math.abs(p.totals.kcal - 2100)).toBeLessThanOrEqual(105);
    expect(p.totals.protein).toBeGreaterThanOrEqual(130 * 0.95);
    expect(p.onTarget).toBe(true);
  });

  it("never uses the same meal twice in a day", () => {
    const p = buildMealPlan({ targetKcal: 2100, targetProtein: 130, dayTargetKcal: 2100, slots: ["breakfast", "lunch", "dinner", "evening_snack"], candidates })!;
    const keys = p.picks.map((x) => x.candidate.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("shuffle gives a different plan, deterministically", () => {
    const input = { targetKcal: 2100, targetProtein: 130, dayTargetKcal: 2100, slots: ["breakfast", "lunch", "dinner", "evening_snack"] as const, candidates };
    const a = buildMealPlan({ ...input, slots: [...input.slots] })!;
    const b = buildMealPlan({ ...input, slots: [...input.slots], rank: 1 })!;
    const sig = (p: typeof a) => p.picks.map((x) => `${x.slot}:${x.candidate.key}:${x.portion}`).join(",");
    expect(sig(b)).not.toBe(sig(a));
    expect(sig(buildMealPlan({ ...input, slots: [...input.slots], rank: 1 })!)).toBe(sig(b));
  });

  it("plans only the meals still open, for what's left of the day", () => {
    const p = buildMealPlan({ targetKcal: 1150, targetProtein: 70, dayTargetKcal: 2100, slots: ["dinner", "evening_snack"], candidates })!;
    expect(p.picks.every((x) => x.slot === "dinner" || x.slot === "evening_snack")).toBe(true);
    expect(Math.abs(p.totals.kcal - 1150)).toBeLessThanOrEqual(105);
  });

  it("says honestly when your foods can't reach the target", () => {
    const p = buildMealPlan({ targetKcal: 2100, targetProtein: 200, dayTargetKcal: 2100, slots: ["breakfast"], candidates })!;
    expect(p.onTarget).toBe(false);
    expect(p.note).toMatch(/closest/i);
  });

  it("returns null when there's nothing to plan with", () => {
    expect(buildMealPlan({ targetKcal: 2000, targetProtein: 100, dayTargetKcal: 2000, slots: ["lunch"], candidates: [c("oats", ["breakfast"], 400, 20)] })).toBeNull();
  });
});

describe("pastMealCandidates", () => {
  const row = (date: string, meal: string, name: string, kcal: number, protein = 10) => ({ logged_on: date, meal, name, calories: kcal, protein_g: protein, carbs_g: 0, fat_g: 0 });
  it("turns meals you've eaten into candidates, most frequent first, with their totals", () => {
    const rows = [
      row("2026-11-28", "breakfast", "Oats", 300),
      row("2026-11-28", "breakfast", "Milk", 120),
      row("2026-11-29", "breakfast", "Milk", 120),
      row("2026-11-29", "breakfast", "Oats", 300),
      row("2026-11-30", "breakfast", "Eggs", 200),
      row("2026-11-30", "lunch", "Dal", 500, 25),
    ];
    const out = pastMealCandidates(rows, 8);
    expect(out.map((x) => [x.name, x.slots, x.per.kcal, x.ref])).toEqual([
      ["Milk + Oats", ["breakfast"], 420, "2026-11-29|breakfast"], // eaten twice; newest copy is used
      ["Eggs", ["breakfast"], 200, "2026-11-30|breakfast"], // ties: newest, then breakfast → snack order
      ["Dal", ["lunch"], 500, "2026-11-30|lunch"],
    ]);
    expect(out[0].kind).toBe("past_meal");
  });
});

describe("where saved meals and recipes fit", () => {
  it("a saved meal named after a meal goes there; otherwise anywhere", () => {
    expect(savedMealSlots("My breakfast")).toEqual(["breakfast"]);
    expect(savedMealSlots("Evening snacks")).toEqual(["evening_snack"]);
    expect(savedMealSlots("Gym day plate")).toEqual(["breakfast", "morning_snack", "lunch", "evening_snack", "dinner"]);
    expect(savedMealSlots("Snacks")).toEqual(["morning_snack", "evening_snack"]);
  });
  it("a recipe goes where you've eaten it before, else lunch and dinner", () => {
    expect(recipeSlots(["dinner", "dinner"])).toEqual(["dinner"]);
    expect(recipeSlots([])).toEqual(["lunch", "dinner"]);
  });
  it("the same dish never appears twice under different labels", () => {
    const dup = [c("curry", ["lunch", "dinner"], 600, 40), { ...c("curry-past", ["dinner"], 600, 40), name: "Curry" }, c("rice", ["lunch", "dinner"], 500, 10)];
    dup[0].name = "Curry";
    const p = buildMealPlan({ targetKcal: 1200, targetProtein: 60, dayTargetKcal: 2000, slots: ["lunch", "dinner"], candidates: dup })!;
    expect(p.picks.filter((x) => x.candidate.name === "Curry")).toHaveLength(1);
  });
});
