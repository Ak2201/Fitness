import { cleanExtra100g, plausiblePer100g, round1 } from "./sanity";
import type { FoodItem, Macros, Nutrients } from "./types";

/** Open Food Facts asks apps to identify themselves. No personal contact details are sent. */
export const OFF_USER_AGENT = "FitPlan/0.1 (personal project)";
const FIELDS = "code,product_name,brands,nutriments,serving_size,serving_quantity";
const KJ_PER_KCAL = 4.184;

type Nutriments = Record<string, number | string | undefined>;

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

function readMacros(n: Nutriments, suffix: "" | "_prepared"): Macros | null {
  const kcal =
    num(n[`energy-kcal${suffix}_100g`]) ??
    (num(n[`energy-kj${suffix}_100g`]) !== undefined ? num(n[`energy-kj${suffix}_100g`])! / KJ_PER_KCAL : undefined) ??
    (num(n[`energy${suffix}_100g`]) !== undefined ? num(n[`energy${suffix}_100g`])! / KJ_PER_KCAL : undefined); // "energy" is kJ
  if (kcal === undefined) return null;
  const m = {
    kcal: round1(kcal),
    protein: round1(num(n[`proteins${suffix}_100g`]) ?? 0),
    carbs: round1(num(n[`carbohydrates${suffix}_100g`]) ?? 0),
    fat: round1(num(n[`fat${suffix}_100g`]) ?? 0),
  };
  return plausiblePer100g(m) ? m : null;
}

/** OFF gives sodium and salt in grams; sodium = salt ÷ 2.5 when only salt is listed. */
const SALT_PER_SODIUM = 2.5;

function readExtra(n: Nutriments, suffix: "" | "_prepared"): Nutrients | null {
  const sodiumG = num(n[`sodium${suffix}_100g`]);
  const saltG = num(n[`salt${suffix}_100g`]);
  const sodiumMg = sodiumG !== undefined ? sodiumG * 1000 : saltG !== undefined ? (saltG / SALT_PER_SODIUM) * 1000 : undefined;
  return cleanExtra100g({ fiber: num(n[`fiber${suffix}_100g`]), sugar: num(n[`sugars${suffix}_100g`]), sodiumMg });
}

/** "xx:maggi" / ["en:nestle", "maggi"] / "Nestlé, Maggi" → "Nestlé" */
function firstBrand(brands: unknown): string | null {
  const raw = Array.isArray(brands) ? brands[0] : typeof brands === "string" ? brands.split(",")[0] : null;
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/^[a-z]{2}:/, "").trim();
  if (!cleaned) return null;
  return cleaned === cleaned.toLowerCase()
    ? cleaned.replace(/(^|[\s\-(/])(\p{L})/gu, (_, pre: string, c: string) => pre + c.toUpperCase())
    : cleaned;
}

interface OffProduct {
  code?: string;
  product_name?: string;
  brands?: unknown;
  nutriments?: Nutriments;
  serving_size?: string;
  serving_quantity?: number | string;
}

export function normalizeOffProduct(raw: unknown): FoodItem | null {
  const p = raw as OffProduct;
  const code = typeof p.code === "string" ? p.code.trim() : "";
  const name = typeof p.product_name === "string" ? p.product_name.trim() : "";
  if (!/^\d{6,14}$/.test(code) || !name) return null;

  const n = p.nutriments ?? {};
  let per100g = readMacros(n, "");
  let note: string | null = null;
  let suffix: "" | "_prepared" = "";
  if (!per100g) {
    per100g = readMacros(n, "_prepared");
    note = per100g ? "as prepared" : null;
    suffix = "_prepared";
  }
  if (!per100g) return null;

  const servingGrams = Number(p.serving_quantity);
  const servings =
    Number.isFinite(servingGrams) && servingGrams > 0 && servingGrams <= 2000
      ? [{ label: `1 serving (${p.serving_size?.trim() || `${round1(servingGrams)} g`})`, grams: round1(servingGrams) }]
      : [];

  return {
    source: "off",
    sourceId: code,
    name: name.charAt(0).toUpperCase() + name.slice(1),
    brand: firstBrand(p.brands),
    kind: "branded",
    note,
    per100g,
    extra100g: readExtra(n, suffix),
    servings,
  };
}

export interface OffFetchOpts {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

async function getJson(url: string, opts: OffFetchOpts): Promise<unknown> {
  const res = await (opts.fetchImpl ?? fetch)(url, {
    signal: opts.signal,
    headers: { Accept: "application/json", "User-Agent": OFF_USER_AGENT },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`OFF ${res.status}`);
  return res.json();
}

export async function searchOff(query: string, opts: OffFetchOpts = {}): Promise<FoodItem[]> {
  const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(query)}&page_size=20&fields=${FIELDS}`;
  const data = (await getJson(url, opts)) as { hits?: unknown[] } | null;
  return (data?.hits ?? []).map(normalizeOffProduct).filter((x): x is FoodItem => x !== null);
}

/** Barcode lookup (also used for product details). */
export async function getOffProduct(code: string, opts: OffFetchOpts = {}): Promise<FoodItem | null> {
  if (!/^\d{6,14}$/.test(code)) return null;
  const data = (await getJson(`https://world.openfoodfacts.org/api/v2/product/${code}?fields=${FIELDS}`, opts)) as {
    status?: number;
    product?: unknown;
  } | null;
  if (!data || data.status === 0 || !data.product) return null;
  return normalizeOffProduct(data.product);
}
