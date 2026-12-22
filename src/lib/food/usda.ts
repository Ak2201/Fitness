import { cleanExtra100g, plausiblePer100g, round1 } from "./sanity";
import type { FoodItem, Macros, Nutrients, Serving } from "./types";

/** USDA FoodData Central nutrient ids. */
const N = {
  kcal: 1008,
  kcalAtwaterGeneral: 2047,
  kcalAtwaterSpecific: 2048,
  kJ: 1062,
  protein: 1003,
  fat: 1004,
  carbs: 1005,
  /** Fiber, total dietary (g). */
  fiber: 1079,
  /** Total sugars incl. NLEA (g); Foundation foods use "Sugars, Total" (1063) instead. */
  sugars: 2000,
  sugarsTotal: 1063,
  /** Sodium, Na (mg). */
  sodium: 1093,
};
const KJ_PER_KCAL = 4.184;
const GENERIC_TYPES = new Set(["Foundation", "SR Legacy", "Survey (FNDDS)"]);

type NutrientMap = Map<number, number>;

function fromSearchNutrients(list: unknown): NutrientMap {
  const m: NutrientMap = new Map();
  if (!Array.isArray(list)) return m;
  for (const n of list as { nutrientId?: number; value?: number; unitName?: string }[]) {
    if (typeof n.nutrientId === "number" && typeof n.value === "number") m.set(n.nutrientId, n.value);
  }
  return m;
}

function fromDetailNutrients(list: unknown): NutrientMap {
  const m: NutrientMap = new Map();
  if (!Array.isArray(list)) return m;
  for (const n of list as { nutrient?: { id?: number }; amount?: number }[]) {
    if (typeof n.nutrient?.id === "number" && typeof n.amount === "number") m.set(n.nutrient.id, n.amount);
  }
  return m;
}

function toMacros(m: NutrientMap): Macros | null {
  const kcal =
    m.get(N.kcal) ??
    m.get(N.kcalAtwaterSpecific) ??
    m.get(N.kcalAtwaterGeneral) ??
    (m.has(N.kJ) ? m.get(N.kJ)! / KJ_PER_KCAL : undefined);
  if (kcal === undefined) return null;
  const macros = {
    kcal: round1(kcal),
    protein: round1(m.get(N.protein) ?? 0),
    carbs: round1(m.get(N.carbs) ?? 0),
    fat: round1(m.get(N.fat) ?? 0),
  };
  return plausiblePer100g(macros) ? macros : null;
}

function toExtra(m: NutrientMap): Nutrients | null {
  return cleanExtra100g({ fiber: m.get(N.fiber), sugar: m.get(N.sugars) ?? m.get(N.sugarsTotal), sodiumMg: m.get(N.sodium) });
}

/** Branded descriptions are often ALL CAPS; make them readable. */
function tidyName(s: string): string {
  const t = s.trim();
  if (t !== t.toUpperCase()) return t;
  return t.toLowerCase().replace(/(^|[\s\-(/])(\p{L})/gu, (_, pre: string, c: string) => pre + c.toUpperCase());
}

interface UsdaFood {
  fdcId?: number;
  description?: string;
  dataType?: string;
  brandOwner?: string;
  brandName?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  householdServingFullText?: string;
  foodNutrients?: unknown;
  foodPortions?: {
    amount?: number | null;
    modifier?: string | null;
    portionDescription?: string | null;
    measureUnit?: { name?: string } | null;
    gramWeight?: number | null;
  }[];
}

function brandedServing(f: UsdaFood): Serving | null {
  const unit = (f.servingSizeUnit ?? "").toLowerCase();
  if (!f.servingSize || f.servingSize <= 0 || !["g", "grm", "ml", "mlt"].includes(unit)) return null;
  const grams = round1(f.servingSize);
  const u = unit.startsWith("m") ? "ml" : "g";
  const household = f.householdServingFullText?.trim();
  return { label: household ? `${household} (${grams} ${u})` : `1 serving (${grams} ${u})`, grams };
}

function portionServings(f: UsdaFood): Serving[] {
  const out: Serving[] = [];
  for (const p of f.foodPortions ?? []) {
    if (!p.gramWeight || p.gramWeight <= 0) continue;
    const unit = p.measureUnit?.name && p.measureUnit.name !== "undetermined" ? p.measureUnit.name : "";
    let label = p.portionDescription?.trim() || [p.amount ?? 1, unit, p.modifier ?? ""].join(" ").replace(/\s+/g, " ").trim();
    if (!label || /quantity not specified/i.test(label)) continue;
    label = `${label} (${round1(p.gramWeight)} g)`;
    if (!out.some((s) => s.label === label)) out.push({ label, grams: round1(p.gramWeight) });
  }
  return out;
}

function toItem(f: UsdaFood, nutrients: NutrientMap, servings: Serving[]): FoodItem | null {
  if (!f.fdcId || !f.description) return null;
  const per100g = toMacros(nutrients);
  if (!per100g) return null;
  const branded = f.dataType === "Branded" || !GENERIC_TYPES.has(f.dataType ?? "");
  return {
    source: "usda",
    sourceId: String(f.fdcId),
    name: tidyName(f.description),
    brand: branded && (f.brandName || f.brandOwner) ? tidyName((f.brandName || f.brandOwner)!) : null,
    kind: branded ? "branded" : "generic",
    note: null,
    per100g,
    extra100g: toExtra(nutrients),
    servings,
  };
}

/** One food from /foods/search (nutrients are per 100 g). */
export function normalizeUsdaSearchFood(raw: unknown): FoodItem | null {
  const f = raw as UsdaFood;
  const serving = brandedServing(f);
  return toItem(f, fromSearchNutrients(f.foodNutrients), serving ? [serving] : []);
}

/** A food from /food/{id}, including household portions. */
export function normalizeUsdaFood(raw: unknown): FoodItem | null {
  const f = raw as UsdaFood;
  const serving = brandedServing(f);
  return toItem(f, fromDetailNutrients(f.foodNutrients), [...(serving ? [serving] : []), ...portionServings(f)]);
}

const BASE = "https://api.nal.usda.gov/fdc/v1";

export interface FetchOpts {
  apiKey: string;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

async function getJson(url: string, opts: FetchOpts): Promise<unknown> {
  const res = await (opts.fetchImpl ?? fetch)(url, { signal: opts.signal, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`USDA ${res.status}`);
  return res.json();
}

/** Generic foods first (whole foods, home dishes), then branded products. */
export async function searchUsda(query: string, opts: FetchOpts): Promise<FoodItem[]> {
  const q = encodeURIComponent(query);
  const key = encodeURIComponent(opts.apiKey);
  const generic = encodeURIComponent("Foundation,SR Legacy,Survey (FNDDS)");
  const [g, b] = await Promise.all([
    getJson(`${BASE}/foods/search?api_key=${key}&query=${q}&pageSize=12&dataType=${generic}`, opts),
    getJson(`${BASE}/foods/search?api_key=${key}&query=${q}&pageSize=12&dataType=Branded`, opts),
  ]);
  const items = [g, b].flatMap((d) => ((d as { foods?: unknown[] }).foods ?? []).map(normalizeUsdaSearchFood));
  return items.filter((x): x is FoodItem => x !== null);
}

export async function getUsdaFood(fdcId: string, opts: FetchOpts): Promise<FoodItem | null> {
  if (!/^\d{1,10}$/.test(fdcId)) return null;
  try {
    return normalizeUsdaFood(await getJson(`${BASE}/food/${fdcId}?api_key=${encodeURIComponent(opts.apiKey)}`, opts));
  } catch (e) {
    if (e instanceof Error && e.message === "USDA 404") return null;
    throw e;
  }
}
