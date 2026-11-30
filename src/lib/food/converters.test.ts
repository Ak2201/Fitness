import { describe, expect, it, vi } from "vitest";
import offProduct from "./__fixtures__/off-product-prepared.json";
import offSearch from "./__fixtures__/off-search-maggi.json";
import usdaBranded from "./__fixtures__/usda-food-branded.json";
import usdaDal from "./__fixtures__/usda-food-fndds-dal.json";
import usdaSrBanana from "./__fixtures__/usda-food-sr-banana.json";
import usdaSearchBanana from "./__fixtures__/usda-search-banana.json";
import usdaSearchDal from "./__fixtures__/usda-search-dal.json";
import { getOffProduct, normalizeOffProduct, OFF_USER_AGENT, searchOff } from "./openFoodFacts";
import { getUsdaFood, normalizeUsdaFood, normalizeUsdaSearchFood, searchUsda } from "./usda";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("USDA converters", () => {
  it("search result: per-100 g macros, readable branded name, brand, serving", () => {
    const item = normalizeUsdaSearchFood(usdaSearchBanana.foods[0])!;
    expect(item).toMatchObject({
      source: "usda",
      sourceId: "2012128",
      name: "Banana",
      brand: "Better'n Peanut Butter",
      kind: "branded",
      per100g: { kcal: 312, protein: 12.5, carbs: 40.6, fat: 6.3 },
      servings: [{ label: "2 Tbsp (32 g)", grams: 32 }],
    });
  });

  it("tidies ALL CAPS names without capitalising after apostrophes", () => {
    const f = { fdcId: 9, description: "MOTHER'S CHOICE WHOLE-WHEAT ATTA", dataType: "Branded", foodNutrients: [{ nutrientId: 1008, value: 340 }] };
    expect(normalizeUsdaSearchFood(f)?.name).toBe("Mother's Choice Whole-Wheat Atta");
  });

  it("generic search result has no brand", () => {
    const sr = usdaSearchBanana.foods.find((f) => f.dataType === "SR Legacy")!;
    const item = normalizeUsdaSearchFood(sr)!;
    expect(item.kind).toBe("generic");
    expect(item.brand).toBeNull();
    expect(item.per100g?.kcal).toBe(346);
  });

  it("FNDDS home dish (dal) from search", () => {
    expect(normalizeUsdaSearchFood(usdaSearchDal.foods[0])).toMatchObject({
      name: "Dal",
      kind: "generic",
      per100g: { kcal: 145 },
    });
  });

  it("detail: household portions with gram weights", () => {
    const banana = normalizeUsdaFood(usdaSrBanana)!;
    expect(banana.name).toBe("Bananas, raw");
    expect(banana.servings).toContainEqual({ label: "1 cup, sliced (150 g)", grams: 150 });
    expect(banana.servings).toContainEqual({ label: "1 large (8\" to 8-7/8\" long) (136 g)", grams: 136 });
    expect(banana.per100g?.kcal).toBeGreaterThan(80);
  });

  it("detail: FNDDS portion descriptions, skipping 'Quantity not specified'", () => {
    const dal = normalizeUsdaFood(usdaDal)!;
    expect(dal.servings).toEqual([{ label: "1 cup (240 g)", grams: 240 }]);
    expect(dal.per100g).toEqual({ kcal: 145, protein: 8.6, carbs: 19.2, fat: 4.3 });
  });

  it("detail: branded serving from servingSize", () => {
    expect(normalizeUsdaFood(usdaBranded)!.servings[0]).toEqual({ label: "2 Tbsp (32 g)", grams: 32 });
  });

  it("falls back to kJ when kcal is missing, and drops foods with no energy", () => {
    const kjOnly = { fdcId: 1, description: "Test", dataType: "Foundation", foodNutrients: [{ nutrientId: 1062, value: 418.4 }] };
    expect(normalizeUsdaSearchFood(kjOnly)?.per100g?.kcal).toBe(100);
    expect(normalizeUsdaSearchFood({ fdcId: 2, description: "No energy", foodNutrients: [] })).toBeNull();
  });

  it("drops implausible data (e.g. 2000 kcal per 100 g)", () => {
    const bad = { fdcId: 3, description: "Typo", dataType: "Branded", foodNutrients: [{ nutrientId: 1008, value: 2000 }] };
    expect(normalizeUsdaSearchFood(bad)).toBeNull();
  });

  it("searchUsda queries generic and branded and lists generic first", async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) =>
      String(url).includes("Branded") ? jsonResponse(usdaSearchBanana) : jsonResponse(usdaSearchDal),
    );
    const items = await searchUsda("banana", { apiKey: "KEY", fetchImpl: fetchImpl as typeof fetch });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(String(fetchImpl.mock.calls[0][0])).toContain("api_key=KEY");
    expect(items[0].name).toBe("Dal");
    expect(items.slice(1).some((i) => i.kind === "branded")).toBe(true);
  });

  it("getUsdaFood rejects bad ids and returns null on 404", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({}, 404));
    expect(await getUsdaFood("abc", { apiKey: "K", fetchImpl: fetchImpl as typeof fetch })).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(await getUsdaFood("123", { apiKey: "K", fetchImpl: fetchImpl as typeof fetch })).toBeNull();
  });

  it("surfaces server errors so the caller can report the source as unavailable", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({}, 500));
    await expect(searchUsda("x", { apiKey: "K", fetchImpl: fetchImpl as typeof fetch })).rejects.toThrow("USDA 500");
  });
});

describe("Open Food Facts converters", () => {
  it("search hit: per-100 g macros, cleaned brand", () => {
    expect(normalizeOffProduct(offSearch.hits[0])).toMatchObject({
      source: "off",
      sourceId: "8901058892819",
      name: "Maggi Noodles",
      brand: "Maggi",
      kind: "branded",
      note: null,
      per100g: { kcal: 388.6, protein: 8.1, carbs: 59.6, fat: 13.6 },
    });
  });

  it("drops hits without nutrition", () => {
    expect(normalizeOffProduct(offSearch.hits[1])).toBeNull();
  });

  it("uses 'as prepared' values when that's all a product has, with its serving", () => {
    expect(normalizeOffProduct(offProduct.product)).toMatchObject({
      name: "Maggi",
      brand: "Nestlé",
      note: "as prepared",
      per100g: { kcal: 384, protein: 8.2, carbs: 59.6, fat: 12.5 },
      servings: [{ label: "1 serving (70 g)", grams: 70 }],
    });
  });

  it("capitalises lowercase brands sensibly", () => {
    const p = { code: "12345678", product_name: "Biscuits", brands: "en:mom's kitchen", nutriments: { "energy-kcal_100g": 450 } };
    expect(normalizeOffProduct(p)?.brand).toBe("Mom's Kitchen");
  });

  it("converts kJ-only energy", () => {
    const p = { code: "12345678", product_name: "Juice", nutriments: { "energy-kj_100g": 209.2 } };
    expect(normalizeOffProduct(p)?.per100g?.kcal).toBe(50);
  });

  it("rejects bad barcodes and missing names", () => {
    expect(normalizeOffProduct({ code: "abc", product_name: "X", nutriments: { "energy-kcal_100g": 100 } })).toBeNull();
    expect(normalizeOffProduct({ code: "12345678", product_name: " ", nutriments: { "energy-kcal_100g": 100 } })).toBeNull();
  });

  it("identifies the app without personal details", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(offSearch));
    const items = await searchOff("maggi", { fetchImpl: fetchImpl as typeof fetch });
    const init = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect((init[1].headers as Record<string, string>)["User-Agent"]).toBe(OFF_USER_AGENT);
    expect(OFF_USER_AGENT).not.toMatch(/@/);
    expect(items).toHaveLength(1);
  });

  it("barcode lookup: product, not found, and invalid code", async () => {
    const found = vi.fn(async () => jsonResponse(offProduct));
    expect((await getOffProduct("8901058000290", { fetchImpl: found as typeof fetch }))?.name).toBe("Maggi");
    const missing = vi.fn(async () => jsonResponse({ status: 0 }));
    expect(await getOffProduct("8901058000291", { fetchImpl: missing as typeof fetch })).toBeNull();
    const never = vi.fn();
    expect(await getOffProduct("12ab", { fetchImpl: never as unknown as typeof fetch })).toBeNull();
    expect(never).not.toHaveBeenCalled();
  });
});
