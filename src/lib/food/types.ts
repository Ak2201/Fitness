export type FoodSource = "usda" | "off" | "custom";
export type LogSource = FoodSource | "quick_add" | "recipe";

/** Energy in kcal, macros in grams. */
export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/**
 * A way to measure a food. Either it has a gram weight (nutrition comes from per100g),
 * or it carries its own nutrition (e.g. a custom "1 roti" with no weight).
 */
export interface Serving {
  label: string;
  grams: number | null;
  nutrition?: Macros;
}

export interface FoodItem {
  source: FoodSource;
  sourceId: string;
  name: string;
  brand: string | null;
  /** Generic (whole/home) foods sort before branded products. */
  kind: "generic" | "branded";
  /** Short qualifier shown with the name, e.g. "as prepared". */
  note: string | null;
  per100g: Macros | null;
  servings: Serving[];
}

export interface SearchResult {
  items: FoodItem[];
  /** Sources that failed or timed out (results from the others are still returned). */
  unavailable: FoodSource[];
}
