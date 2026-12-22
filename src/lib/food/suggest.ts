import type { GapPick } from "@/lib/validation/food";
import type { BuiltinFood } from "./builtin";
import { builtinToItem } from "./builtin";
import { customFoodToItem, type CustomFoodRow } from "./custom";
import { formatQuantity, totalsFor, unitOptions, type Meal } from "./nutrition";
import type { RecentFood } from "./recent";
import type { FoodItem } from "./types";

/**
 * "Close the gap": up to three foods that fit what's left of today's calories, picked for protein
 * when protein is short and for lightness when it isn't. Pure and deterministic (ties keep list order).
 */

/** Below this many kcal left there's nothing worth suggesting. */
export const GAP_MIN_KCAL = 80;
/** Suggestions may go this far over what's left (5%). */
export const GAP_TOLERANCE = 1.05;
/** Protein counts as "short" with at least this many grams to go. */
export const PROTEIN_SHORT_G = 5;
/** A protein idea must bring at least this much protein. */
const MIN_PROTEIN_G = 5;
/** A light idea must still be a bit of food (not black coffee). */
const MIN_LIGHT_KCAL = 30;
/** A meal's share is a soft cap: never smaller than this, so snack slots still get real ideas. */
const MIN_SLOT_CAP = 150;

/** Toppings and add-ons, never suggested on their own. */
const NEVER = new Set(["Chutneys", "Fats", "Sweeteners"]);
/** Not offered as a "light" idea. */
const NOT_LIGHT = new Set(["Sweets"]);

export interface GapAmount {
  unitLabel: string;
  quantity: number;
}

export interface GapCandidate {
  item: FoodItem;
  /** Built-in category, or null for the user's own foods (each counts as its own group). */
  category: string | null;
  /** Amounts to try, in order of preference. */
  amounts: GapAmount[];
}

export interface GapIdea {
  key: string;
  name: string;
  servingLabel: string;
  unitLabel: string;
  quantity: number;
  kcal: number;
  protein: number;
  why: string;
  /** `<source>:<id>` for the Add food link. */
  pick: string;
}

export type GapStatus = "ideas" | "close" | "over" | "none";

export interface GapResult {
  status: GapStatus;
  mode: "protein" | "light";
  message: string;
  ideas: GapIdea[];
}

const SAFE_ID = /^[A-Za-z0-9-]{1,64}$/;
const keyOf = (item: FoodItem) => `${item.source}:${item.sourceId}`;

/** Built-in foods, each at its household servings (one of each). Toppings are left out. */
export function builtinCandidates(foods: readonly BuiltinFood[]): GapCandidate[] {
  return foods
    .filter((f) => !NEVER.has(f.category) && f.servings.length > 0)
    .map((f) => ({ item: builtinToItem(f), category: f.category, amounts: f.servings.map((s) => ({ unitLabel: s.label, quantity: 1 })) }));
}

/**
 * The user's frequent foods at their usual amount (or one unit if that's too much). Built-in ones
 * keep their category, so toppings stay out and the one-per-category rule still applies.
 */
export function frequentCandidates(list: readonly RecentFood[], builtins: readonly BuiltinFood[] = []): GapCandidate[] {
  const categoryOf = new Map(builtins.map((f) => [f.slug, f.category]));
  return list.flatMap((r) => {
    if (!SAFE_ID.test(r.item.sourceId)) return [];
    const category = r.item.source === "builtin" ? (categoryOf.get(r.item.sourceId) ?? null) : null;
    if (category && NEVER.has(category)) return [];
    const amounts: GapAmount[] = [{ unitLabel: r.lastUnit, quantity: r.lastQuantity }];
    if (r.lastUnit !== "g" && r.lastQuantity > 1) amounts.push({ unitLabel: r.lastUnit, quantity: 1 });
    return [{ item: r.item, category, amounts }];
  });
}

/** Frequent foods first, then built-ins, without repeats. */
export function gapCandidates(frequent: readonly RecentFood[], builtins: readonly BuiltinFood[]): GapCandidate[] {
  const seen = new Set<string>();
  const out: GapCandidate[] = [];
  for (const c of [...frequentCandidates(frequent, builtins), ...builtinCandidates(builtins)]) {
    const k = keyOf(c.item);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(c);
  }
  return out;
}

/** Which meal it probably is at this hour (0–23) in the user's time zone. */
export function slotForHour(hour: number): Meal {
  if (hour >= 4 && hour < 10) return "breakfast";
  if (hour >= 10 && hour < 12) return "morning_snack";
  if (hour >= 12 && hour < 15) return "lunch";
  if (hour >= 15 && hour < 18) return "evening_snack";
  return "dinner";
}

export function servingLabel(a: GapAmount): string {
  if (a.unitLabel === "g") return `${formatQuantity(a.quantity)} g`;
  return a.quantity === 1 ? a.unitLabel : `${formatQuantity(a.quantity)} × ${a.unitLabel}`;
}

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

interface Scored {
  c: GapCandidate;
  index: number;
  amount: GapAmount;
  kcal: number;
  protein: number;
}

/** Each amount the candidate offers, with the numbers the amount picker will show. */
function sized(c: GapCandidate): Omit<Scored, "c" | "index">[] {
  const options = unitOptions(c.item);
  return c.amounts.flatMap((amount) => {
    const unit = options.find((o) => o.label === amount.unitLabel);
    if (!unit || !(amount.quantity > 0)) return [];
    const t = totalsFor(unit.perUnit, amount.quantity);
    return [{ amount, kcal: t.kcal, protein: t.protein }];
  });
}

export function suggestGapFoods(input: {
  kcalLeft: number;
  proteinLeft: number;
  /** The current meal's share of the day (kcal), used as a soft size cap. */
  slotBudget?: number | null;
  candidates: readonly GapCandidate[];
  limit?: number;
}): GapResult {
  const { slotBudget, candidates, limit = 3 } = input;
  // Whole numbers, like the rings show (so "80 kcal left" never sits beside "you're close").
  const kcalLeft = Math.round(input.kcalLeft);
  const proteinLeft = Math.round(input.proteinLeft);
  const mode = proteinLeft >= PROTEIN_SHORT_G ? "protein" : "light";

  if (kcalLeft < 0) {
    return {
      status: "over",
      mode,
      ideas: [],
      message: `You're ${fmt(-kcalLeft)} kcal past today's target, so no ideas for now. One day doesn't undo your progress. Tomorrow is a fresh start.`,
    };
  }
  if (kcalLeft < GAP_MIN_KCAL) {
    return { status: "close", mode, ideas: [], message: "You're close to your target. Nice work today." };
  }

  const cap = (slotBudget && slotBudget > 0 ? Math.min(kcalLeft, Math.max(slotBudget, MIN_SLOT_CAP)) : kcalLeft) * GAP_TOLERANCE;

  const scored: Scored[] = [];
  candidates.forEach((c, index) => {
    if (mode === "light" && c.category && NOT_LIGHT.has(c.category)) return;
    const fits = sized(c).filter((s) => s.kcal > 0 && s.kcal <= cap && (mode === "protein" ? s.protein >= MIN_PROTEIN_G : s.kcal >= MIN_LIGHT_KCAL));
    if (fits.length === 0) return;
    // Protein: the amount with the most protein (first on ties). Light: the first amount that fits.
    const best = mode === "protein" ? fits.reduce((a, b) => (b.protein > a.protein ? b : a)) : fits[0];
    scored.push({ c, index, ...best });
  });

  scored.sort((a, b) => (mode === "protein" ? b.protein / b.kcal - a.protein / a.kcal : a.kcal - b.kcal) || a.index - b.index);

  const picked: Scored[] = [];
  const groups = new Set<string>();
  for (const s of scored) {
    if (picked.length >= limit) break;
    if (s.c.category) {
      if (groups.has(s.c.category)) continue;
      groups.add(s.c.category);
    }
    picked.push(s);
  }

  const left = (kcal: number) => `${kcal > kcalLeft ? "close to" : "fits"} your ${fmt(kcalLeft)} kcal left`;
  const ideas: GapIdea[] = picked.map((s) => ({
    key: keyOf(s.c.item),
    name: s.c.item.name,
    servingLabel: servingLabel(s.amount),
    unitLabel: s.amount.unitLabel,
    quantity: s.amount.quantity,
    kcal: Math.round(s.kcal),
    protein: s.protein,
    why: mode === "protein" ? `+${fmt(s.protein)} g protein, ${left(Math.round(s.kcal))}` : `Light at ${fmt(s.kcal)} kcal, ${left(Math.round(s.kcal))}`,
    pick: keyOf(s.c.item),
  }));

  if (ideas.length === 0) {
    return { status: "none", mode, ideas, message: `Nothing in your foods fits ${fmt(kcalLeft)} kcal right now. A smaller portion of something you like may fit.` };
  }
  const message =
    mode === "protein"
      ? `You have ${fmt(kcalLeft)} kcal and ${fmt(proteinLeft)} g protein left. These fit.`
      : `Protein is covered. You have ${fmt(kcalLeft)} kcal left. Some light ideas:`;
  return { status: "ideas", mode, ideas, message };
}

/**
 * Add food, opened on this idea's food and amount. Built-ins carry their serving label (our own
 * text); the user's own foods carry only the amount, and the server uses their usual unit.
 */
export function gapLink(idea: Pick<GapIdea, "pick" | "unitLabel" | "quantity">, meal: Meal, date: string): string {
  const q = new URLSearchParams({ meal, date, pick: idea.pick });
  if (idea.pick.startsWith("builtin:")) q.set("unit", idea.unitLabel);
  q.set("qty", String(idea.quantity));
  return `/food/add?${q.toString()}`;
}

/**
 * The food an Add food link points at, looked up in the server's own lists (built-ins, then the
 * user's recent/frequent foods, then My foods). Unknown picks give null: the page just opens normally.
 */
export function resolveGapPick(
  pick: GapPick | null,
  lists: { builtins: ReadonlyMap<string, BuiltinFood>; recent: readonly RecentFood[]; frequent: readonly RecentFood[]; customFoods: readonly CustomFoodRow[] },
): { item: FoodItem; initial?: GapAmount } | null {
  if (!pick) return null;
  let item: FoodItem | undefined;
  let unitLabel: string | undefined;
  if (pick.source === "builtin") {
    const f = lists.builtins.get(pick.sourceId);
    item = f && builtinToItem(f);
    unitLabel = pick.unitLabel;
  } else {
    const key = `${pick.source}:${pick.sourceId}`;
    const logged = [...lists.frequent, ...lists.recent].find((r) => keyOf(r.item) === key);
    item = logged?.item;
    unitLabel = logged?.lastUnit;
    if (!item && pick.source === "custom") {
      const row = lists.customFoods.find((c) => c.id === pick.sourceId);
      item = row && customFoodToItem(row);
    }
  }
  if (!item) return null;
  return unitLabel && pick.quantity ? { item, initial: { unitLabel, quantity: pick.quantity } } : { item };
}
