import "server-only";
import { cacheLife } from "next/cache";
import { getOffProduct, searchOff } from "./openFoodFacts";
import type { FoodItem } from "./types";
import { getUsdaFood, searchUsda } from "./usda";

/** Free key from api.data.gov. DEMO_KEY works for development (about 30 requests/hour). */
const usdaKey = () => process.env.USDA_FDC_API_KEY || "DEMO_KEY";
const TIMEOUT_MS = 4000;

// Results aren't user-specific, so they're cached for a day. Failures throw and aren't cached.

export async function cachedSearchUsda(query: string): Promise<FoodItem[]> {
  "use cache";
  cacheLife("days");
  return searchUsda(query, { apiKey: usdaKey(), signal: AbortSignal.timeout(TIMEOUT_MS) });
}

export async function cachedSearchOff(query: string): Promise<FoodItem[]> {
  "use cache";
  cacheLife("days");
  return searchOff(query, { signal: AbortSignal.timeout(TIMEOUT_MS) });
}

export async function cachedUsdaFood(fdcId: string): Promise<FoodItem | null> {
  "use cache";
  cacheLife("days");
  return getUsdaFood(fdcId, { apiKey: usdaKey(), signal: AbortSignal.timeout(TIMEOUT_MS) });
}

export async function cachedOffProduct(code: string): Promise<FoodItem | null> {
  "use cache";
  cacheLife("days");
  return getOffProduct(code, { signal: AbortSignal.timeout(TIMEOUT_MS) });
}
