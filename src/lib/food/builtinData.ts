import data from "@/data/indian-foods.json";
import type { BuiltinFood } from "./builtin";

/** The built-in food list (src/data/indian-foods.json). */
export const BUILTIN_FOODS: readonly BuiltinFood[] = data.foods as BuiltinFood[];
export const BUILTIN_BY_SLUG: ReadonlyMap<string, BuiltinFood> = new Map(BUILTIN_FOODS.map((f) => [f.slug, f]));
