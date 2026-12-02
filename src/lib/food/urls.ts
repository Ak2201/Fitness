import type { FoodSource } from "./types";

/** Links are built on the server from source + id, never taken from user input. */
export function sourceUrl(source: FoodSource, sourceId: string): string | null {
  if (source === "usda" && /^\d{1,10}$/.test(sourceId)) return `https://fdc.nal.usda.gov/food-details/${sourceId}/nutrients`;
  if (source === "off" && /^\d{6,14}$/.test(sourceId)) return `https://world.openfoodfacts.org/product/${sourceId}`;
  return null;
}

export const SOURCE_LABELS: Record<FoodSource | "quick_add" | "recipe", string> = {
  usda: "USDA",
  off: "Open Food Facts",
  custom: "My foods",
  quick_add: "Quick add",
  recipe: "Recipe",
  builtin: "Built-in",
};
