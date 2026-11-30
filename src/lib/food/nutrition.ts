import { isoWeekday } from "@/lib/training/schedule";
import { round1, roundMacros } from "./sanity";
import type { FoodItem, Macros } from "./types";

export const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
export type Meal = (typeof MEALS)[number];
export const MEAL_LABELS: Record<Meal, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snacks" };

export const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

/** One way to measure a food in the amount picker. Quantity × perUnit = what gets logged. */
export interface UnitOption {
  key: string;
  label: string;
  /** Grams in one unit, when known. */
  gramsPerUnit: number | null;
  perUnit: Macros;
}

const scaleMacros = (m: Macros, factor: number): Macros => ({
  kcal: m.kcal * factor,
  protein: m.protein * factor,
  carbs: m.carbs * factor,
  fat: m.fat * factor,
});

/** Grams (when the food has per-100 g data) plus every serving the source provides. */
export function unitOptions(food: FoodItem): UnitOption[] {
  const out: UnitOption[] = [];
  if (food.per100g) out.push({ key: "g", label: "g", gramsPerUnit: 1, perUnit: scaleMacros(food.per100g, 0.01) });
  food.servings.forEach((s, i) => {
    if (s.grams && food.per100g) {
      out.push({ key: `s${i}`, label: s.label, gramsPerUnit: s.grams, perUnit: scaleMacros(food.per100g, s.grams / 100) });
    } else if (s.nutrition) {
      out.push({ key: `s${i}`, label: s.label, gramsPerUnit: s.grams, perUnit: s.nutrition });
    }
  });
  return out;
}

/** Sensible starting amount: 1 serving if there is one, otherwise 100 g. */
export function defaultSelection(options: readonly UnitOption[]): { key: string; quantity: number } {
  const serving = options.find((o) => o.key !== "g");
  return serving ? { key: serving.key, quantity: 1 } : { key: "g", quantity: 100 };
}

export function totalsFor(perUnit: Macros, quantity: number): Macros {
  return roundMacros(scaleMacros(perUnit, quantity));
}

export function sumMacros(items: readonly Macros[]): Macros {
  return roundMacros(
    items.reduce(
      (t, m) => ({ kcal: t.kcal + m.kcal, protein: t.protein + m.protein, carbs: t.carbs + m.carbs, fat: t.fat + m.fat }),
      ZERO,
    ),
  );
}

export function groupByMeal<T extends { meal: string }>(entries: readonly T[]): Record<Meal, T[]> {
  const out: Record<Meal, T[]> = { breakfast: [], lunch: [], dinner: [], snack: [] };
  for (const e of entries) if ((MEALS as readonly string[]).includes(e.meal)) out[e.meal as Meal].push(e);
  return out;
}

export interface PlanTargets {
  calorie_target: number;
  protein_g: number;
  fat_g: number;
  carb_g: number;
  training_day_calories: number | null;
  rest_day_calories: number | null;
  training_day_carb_g: number | null;
  rest_day_carb_g: number | null;
}

export interface DayTarget {
  calories: number;
  proteinG: number;
  fatG: number;
  carbG: number;
  dayType: "training" | "rest" | null;
}

/** The target for a calendar date: training or rest-day numbers when the plan has them. */
export function targetForDate(date: string, plan: PlanTargets, liftingDays: readonly number[] | null): DayTarget {
  const base = { calories: plan.calorie_target, proteinG: plan.protein_g, fatG: plan.fat_g, carbG: plan.carb_g };
  const hasSplit =
    plan.training_day_calories !== null &&
    plan.rest_day_calories !== null &&
    plan.training_day_carb_g !== null &&
    plan.rest_day_carb_g !== null;
  if (!hasSplit || !liftingDays) return { ...base, dayType: null };

  const weekday = isoWeekday(new Date(`${date}T12:00:00`));
  const training = liftingDays.includes(weekday);
  return {
    ...base,
    calories: training ? plan.training_day_calories! : plan.rest_day_calories!,
    carbG: training ? plan.training_day_carb_g! : plan.rest_day_carb_g!,
    dayType: training ? "training" : "rest",
  };
}

/** Whole kcal left (negative when over). */
export function caloriesRemaining(target: number, eatenKcal: number): number {
  return Math.round(target - eatenKcal);
}

/** Display helper: "1.5" not "1.50", "100" not "100.0". */
export function formatQuantity(q: number): string {
  return String(round1(q));
}
