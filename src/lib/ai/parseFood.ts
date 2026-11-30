import { z } from "zod";
import { unitOptions, type UnitOption } from "@/lib/food/nutrition";
import type { FoodItem } from "@/lib/food/types";

/** What the model is asked to return (kept simple for structured outputs; validated strictly below). */
export const FoodParseOutput = z.object({
  items: z.array(
    z.object({
      name: z.string(),
      quantity: z.number(),
      unit: z.string(),
      searchQuery: z.string(),
      estimatedGrams: z.number().nullable(),
    }),
  ),
});

/** Strict check of the model's output before the app uses it. */
export const parsedFoodSchema = z.object({
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        quantity: z.number().positive().max(100),
        unit: z.string().trim().toLowerCase().max(30),
        searchQuery: z.string().trim().min(2).max(60),
        estimatedGrams: z.number().positive().max(3000).nullable(),
      }),
    )
    .max(15),
});
export type ParsedFoodItem = z.infer<typeof parsedFoodSchema>["items"][number];

export const parseFoodRequestSchema = z.object({ text: z.string().trim().min(2, "Type what you ate").max(500, "Keep it under 500 characters") });

const GRAM_UNITS = new Set(["g", "gram", "grams", "gm", "gms"]);
const KG_UNITS = new Set(["kg", "kilogram", "kilograms"]);
const ML_UNITS = new Set(["ml", "millilitre", "milliliter", "millilitres", "milliliters"]);
const COUNT_WORDS = ["piece", "pc", "pcs", "whole", "each", "medium", "large", "small", "item", "serving"];

export interface ServingChoice {
  key: string;
  quantity: number;
  /** True when the amount came from the AI's typical-weight guess rather than a listed serving. */
  estimated: boolean;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Picks the best unit and amount for a parsed item among a food's unit options:
 * grams for weights, a serving whose label contains the unit word ("cup", "slice", "large"…),
 * a count serving for whole items, else the AI's typical-weight estimate, else the default.
 */
export function matchServing(item: ParsedFoodItem, options: readonly UnitOption[]): ServingChoice {
  const g = options.find((o) => o.key === "g");
  const servings = options.filter((o) => o.key !== "g");
  const unit = item.unit.trim().toLowerCase();

  if (g && GRAM_UNITS.has(unit)) return { key: "g", quantity: round1(item.quantity), estimated: false };
  if (g && KG_UNITS.has(unit)) return { key: "g", quantity: round1(item.quantity * 1000), estimated: false };
  if (g && ML_UNITS.has(unit)) return { key: "g", quantity: round1(item.quantity), estimated: true }; // ~1 g per ml

  if (unit) {
    const word = unit.replace(/s$/, "");
    const byWord = servings.find((s) => new RegExp(`\\b${word}`, "i").test(s.label));
    if (byWord) return { key: byWord.key, quantity: item.quantity, estimated: false };
  }

  const isCount = unit === "" || COUNT_WORDS.includes(unit.replace(/s$/, ""));
  if (isCount && servings.length) {
    const countServing = servings.find((s) => COUNT_WORDS.some((w) => new RegExp(`\\b${w}`, "i").test(s.label))) ?? servings[0];
    return { key: countServing.key, quantity: item.quantity, estimated: false };
  }

  if (g && item.estimatedGrams) return { key: "g", quantity: round1(item.estimatedGrams * item.quantity), estimated: true };
  if (servings.length) return { key: servings[0].key, quantity: item.quantity, estimated: false };
  return { key: g ? "g" : (options[0]?.key ?? "g"), quantity: g ? 100 : 1, estimated: Boolean(g) };
}

/** Results are already ordered (My foods, generic, branded); prefer a My foods entry that matches the name. */
export function pickMatches(item: ParsedFoodItem, results: readonly FoodItem[]): { best: FoodItem | null; alternatives: FoodItem[] } {
  const usable = results.filter((r) => unitOptions(r).length > 0);
  const name = item.name.toLowerCase();
  const mine = usable.find((r) => r.source === "custom" && (name.includes(r.name.toLowerCase()) || r.name.toLowerCase().includes(name)));
  const best = mine ?? usable[0] ?? null;
  return { best, alternatives: usable.filter((r) => r !== best).slice(0, 4) };
}

export interface MatchedItem {
  parsed: ParsedFoodItem;
  best: FoodItem | null;
  alternatives: FoodItem[];
  choice: ServingChoice | null;
}

export function buildMatchedItem(parsed: ParsedFoodItem, results: readonly FoodItem[]): MatchedItem {
  const { best, alternatives } = pickMatches(parsed, results);
  return { parsed, best, alternatives, choice: best ? matchServing(parsed, unitOptions(best)) : null };
}
