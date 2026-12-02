import type { FoodItem, FoodSource, SearchResult } from "./types";

export interface SearchDeps {
  usda: (q: string) => Promise<FoodItem[]>;
  off: (q: string) => Promise<FoodItem[]>;
  /** The user's own foods, already filtered by the query. */
  custom: FoodItem[];
  /** Built-in foods matching the query (shown first). */
  builtin?: FoodItem[];
  timeoutMs?: number;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** Alternates two lists: a1, b1, a2, b2, … */
function interleave<T>(a: readonly T[], b: readonly T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) out.push(a[i]);
    if (i < b.length) out.push(b[i]);
  }
  return out;
}

/**
 * Queries USDA and Open Food Facts in parallel. A source that fails or is slow is reported in
 * `unavailable` instead of failing the search. Order: built-in foods, your own foods, then generic foods,
 * then branded products from both sources mixed together.
 */
export async function searchAllSources(query: string, deps: SearchDeps): Promise<SearchResult> {
  const ms = deps.timeoutMs ?? 4000;
  const [usda, off] = await Promise.allSettled([withTimeout(deps.usda(query), ms), withTimeout(deps.off(query), ms)]);

  const unavailable: FoodSource[] = [];
  const usdaItems = usda.status === "fulfilled" ? usda.value : (unavailable.push("usda"), []);
  const offItems = off.status === "fulfilled" ? off.value : (unavailable.push("off"), []);

  const generic = usdaItems.filter((i) => i.kind === "generic");
  const branded = interleave(
    usdaItems.filter((i) => i.kind === "branded"),
    offItems,
  );

  const seen = new Set<string>();
  const items = [...(deps.builtin ?? []), ...deps.custom, ...generic, ...branded].filter((i) => {
    const key = `${i.source}:${i.sourceId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { items: items.slice(0, 40), unavailable };
}
