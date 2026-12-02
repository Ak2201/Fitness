import { isSnack, MEAL_LABELS, MEALS, SNACKS, type Meal } from "./nutrition";
import type { Macros } from "./types";

/**
 * Meal plans from your own food: whole meals you've eaten before, saved meals and recipes. A small,
 * deterministic beam search picks one option per open meal (snack optional) to land close to the
 * calories left and at least the protein left. The numbers are decided here; nothing comes from AI.
 */
export interface Candidate {
  key: string;
  kind: "past_meal" | "saved_meal" | "recipe";
  /** past_meal: "YYYY-MM-DD|meal"; saved_meal / recipe: id. */
  ref: string;
  name: string;
  slots: Meal[];
  /** Nutrition for portion 1 (a whole meal, or one recipe serving). */
  per: Macros;
  portions: number[];
}

export interface Pick {
  slot: Meal;
  candidate: Candidate;
  portion: number;
  macros: Macros;
}

export interface MealPlan {
  picks: Pick[];
  totals: Macros;
  kcalOff: number;
  proteinShort: number;
  onTarget: boolean;
  note: string;
}

export interface PlanInput {
  targetKcal: number;
  targetProtein: number;
  /** The whole day's calorie target (the ±5% tolerance is of this). */
  dayTargetKcal: number;
  slots: Meal[];
  candidates: readonly Candidate[];
  /** 0 = best plan; 1, 2… = next different plans ("Shuffle"). */
  rank?: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const scale = (m: Macros, k: number): Macros => ({ kcal: round1(m.kcal * k), protein: round1(m.protein * k), carbs: round1(m.carbs * k), fat: round1(m.fat * k) });
const add = (a: Macros, b: Macros): Macros => ({ kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat });
const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
const BEAM = 400;

function score(t: Macros, input: PlanInput, picks: Pick[]): number {
  const kcalErr = (Math.abs(t.kcal - input.targetKcal) / Math.max(input.dayTargetKcal, 1)) * 100;
  const proteinShort = (Math.max(0, input.targetProtein - t.protein) / Math.max(input.targetProtein, 1)) * 100;
  const odd = picks.filter((p) => p.portion !== 1).length * 0.5; // prefer normal portions
  return kcalErr + proteinShort * 1.5 + odd;
}

export function buildMealPlan(input: PlanInput): MealPlan | null {
  const required = input.slots.filter((s) => !isSnack(s));
  const optionsFor = (slot: Meal) =>
    input.candidates.filter((c) => c.slots.includes(slot)).flatMap((c) => c.portions.map((portion) => ({ slot, candidate: c, portion, macros: scale(c.per, portion) })));
  if (required.some((s) => optionsFor(s).length === 0)) return null;
  if (input.slots.length === 0) return null;

  type Partial = { picks: Pick[]; totals: Macros };
  let beam: Partial[] = [{ picks: [], totals: ZERO }];
  const order = [...required, ...input.slots.filter((s) => isSnack(s))];
  order.forEach((slot, depth) => {
    const opts = optionsFor(slot);
    const next: Partial[] = [];
    for (const b of beam) {
      if (isSnack(slot)) next.push(b); // a snack is optional
      for (const o of opts) {
        // Not the same meal twice (also when it shows up twice, e.g. as a recipe and as a past dinner).
        if (b.picks.some((p) => p.candidate.key === o.candidate.key || p.candidate.name.toLowerCase() === o.candidate.name.toLowerCase())) continue;
        next.push({ picks: [...b.picks, o], totals: add(b.totals, o.macros) });
      }
    }
    // Rank partial plans against the share of the target the filled meals should cover so far.
    const share = (depth + 1) / order.length;
    const partialInput = { ...input, targetKcal: input.targetKcal * share, targetProtein: input.targetProtein * share };
    next.sort((x, y) => score(x.totals, depth === order.length - 1 ? input : partialInput, x.picks) - score(y.totals, depth === order.length - 1 ? input : partialInput, y.picks));
    beam = next.slice(0, BEAM);
  });

  const seen = new Set<string>();
  const distinct = beam.filter((b) => {
    const sig = b.picks.map((p) => p.candidate.key).sort().join(",");
    if (seen.has(sig)) return false;
    seen.add(sig);
    return b.picks.length > 0;
  });
  if (distinct.length === 0) return null;
  const chosen = distinct[(input.rank ?? 0) % distinct.length];

  const totals = { kcal: Math.round(chosen.totals.kcal), protein: round1(chosen.totals.protein), carbs: round1(chosen.totals.carbs), fat: round1(chosen.totals.fat) };
  const kcalOff = Math.round(totals.kcal - input.targetKcal);
  const proteinShort = Math.max(0, round1(input.targetProtein - totals.protein));
  const onTarget = Math.abs(kcalOff) <= input.dayTargetKcal * 0.05 && totals.protein >= input.targetProtein * 0.95;
  const note = onTarget
    ? "Within 5% of your calories with enough protein."
    : `The closest your saved foods get: ${Math.abs(kcalOff)} kcal ${kcalOff > 0 ? "over" : "under"}${proteinShort > 0 ? ` and ${Math.round(proteinShort)} g short on protein` : ""}. Saving more meals or recipes gives better plans.`;
  const picks = [...chosen.picks].sort((a, b) => ORDER.indexOf(a.slot) - ORDER.indexOf(b.slot));
  return { picks, totals, kcalOff, proteinShort, onTarget, note };
}
const ORDER: readonly Meal[] = MEALS;

/** One logged food row (only what's needed to rebuild whole past meals). */
export interface PastRow {
  logged_on: string;
  meal: string;
  name: string;
  calories: number | string;
  protein_g: number | string;
  carbs_g: number | string;
  fat_g: number | string;
}

/** Whole meals you've eaten (same set of foods in the same meal), most frequent first. */
export function pastMealCandidates(rows: readonly PastRow[], perSlot = 8): Candidate[] {
  const meals = new Map<string, { date: string; meal: Meal; names: string[]; totals: Macros }>();
  for (const r of rows) {
    if (!ORDER.includes(r.meal as Meal)) continue;
    const id = `${r.logged_on}|${r.meal}`;
    const m = meals.get(id) ?? { date: r.logged_on, meal: r.meal as Meal, names: [], totals: ZERO };
    m.names.push(r.name.trim());
    m.totals = add(m.totals, { kcal: Number(r.calories), protein: Number(r.protein_g), carbs: Number(r.carbs_g), fat: Number(r.fat_g) });
    meals.set(id, m);
  }
  const groups = new Map<string, { count: number; latest: { date: string; meal: Meal; names: string[]; totals: Macros } }>();
  for (const m of meals.values()) {
    const sig = `${m.meal}:${[...m.names].map((n) => n.toLowerCase()).sort().join("+")}`;
    const g = groups.get(sig);
    if (!g) groups.set(sig, { count: 1, latest: m });
    else {
      g.count++;
      if (m.date > g.latest.date) g.latest = m;
    }
  }
  const bySlot = new Map<Meal, Candidate[]>();
  const sorted = [...groups.entries()].sort(
    (a, b) =>
      b[1].count - a[1].count ||
      b[1].latest.date.localeCompare(a[1].latest.date) ||
      ORDER.indexOf(a[1].latest.meal) - ORDER.indexOf(b[1].latest.meal) ||
      a[0].localeCompare(b[0]),
  );
  for (const [sig, g] of sorted) {
    const list = bySlot.get(g.latest.meal) ?? [];
    if (list.length >= perSlot || g.latest.totals.kcal < 50) continue;
    list.push({
      key: `past:${sig}`,
      kind: "past_meal",
      ref: `${g.latest.date}|${g.latest.meal}`,
      name: [...g.latest.names].sort((a, b) => a.localeCompare(b)).join(" + ").slice(0, 120),
      slots: [g.latest.meal],
      per: { kcal: round1(g.latest.totals.kcal), protein: round1(g.latest.totals.protein), carbs: round1(g.latest.totals.carbs), fat: round1(g.latest.totals.fat) },
      portions: [1],
    });
    bySlot.set(g.latest.meal, list);
  }
  return sorted.flatMap(([sig]) => [...bySlot.values()].flat().filter((c) => c.key === `past:${sig}`));
}

/** Where a saved meal fits: the meal its name mentions ("My breakfast"), otherwise any meal. */
export function savedMealSlots(name: string): Meal[] {
  const n = name.toLowerCase();
  const named = ORDER.filter((m) => n.includes(MEAL_LABELS[m].toLowerCase()) || n.includes(m));
  if (named.length === 0 && n.includes("snack")) return [...SNACKS];
  return named.length ? named : [...ORDER];
}

/** Where a recipe fits: the meals you've logged it in before, otherwise lunch and dinner. */
export function recipeSlots(loggedIn: readonly string[]): Meal[] {
  const seen = ORDER.filter((m) => loggedIn.includes(m));
  return seen.length ? seen : ["lunch", "dinner"];
}
