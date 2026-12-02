import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FoodItem } from "@/lib/food/types";

let signedIn = true;
let fixedUser: string | null = null;
const customRows: unknown[] = [];
const ilike = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getApiUser: async () =>
    signedIn
      ? {
          userId: fixedUser ?? `user-${Math.random()}`, // fresh user per call unless a test pins one
          supabase: {
            from: () => {
              const b: Record<string, unknown> = {};
              b.select = () => b;
              b.ilike = (...args: unknown[]) => {
                ilike(...args);
                return b;
              };
              b.order = () => b;
              b.limit = () => Promise.resolve({ data: customRows, error: null });
              return b;
            },
          },
        }
      : null,
}));

const dal: FoodItem = {
  source: "usda",
  sourceId: "2707427",
  name: "Dal",
  brand: null,
  kind: "generic",
  note: null,
  per100g: { kcal: 145, protein: 8.6, carbs: 19.2, fat: 4.3 },
  servings: [{ label: "1 cup (240 g)", grams: 240 }],
};
const providers = {
  cachedSearchUsda: vi.fn(async () => [dal]),
  cachedSearchOff: vi.fn(async (): Promise<FoodItem[]> => {
    throw new Error("OFF 503");
  }),
  cachedUsdaFood: vi.fn(async (id: string) => (id === "2707427" ? dal : null)),
  cachedOffProduct: vi.fn(async (): Promise<FoodItem | null> => null),
};
vi.mock("@/lib/food/providers", () => providers);

const search = await import("../search/route");
const detail = await import("../[source]/[id]/route");

const req = (url: string) => new NextRequest(new URL(url, "http://localhost"));
const detailCall = (source: string, id: string) =>
  detail.GET(req(`/api/foods/${source}/${id}`), { params: Promise.resolve({ source, id }) } as never);

beforeEach(() => {
  signedIn = true;
  fixedUser = null;
  customRows.length = 0;
  ilike.mockClear();
});

describe("GET /api/foods/search", () => {
  it("requires sign-in", async () => {
    signedIn = false;
    const res = await search.GET(req("/api/foods/search?q=dal"));
    expect(res.status).toBe(401);
  });

  it("validates the query", async () => {
    const res = await search.GET(req("/api/foods/search?q=a"));
    expect(res.status).toBe(400);
    expect(providers.cachedSearchUsda).not.toHaveBeenCalledWith("a");
  });

  it("returns built-in foods, then my foods, labels sources, and reports a failed source", async () => {
    customRows.push({ id: "c1", name: "Dal tadka (home)", serving_label: "1 bowl", grams_per_serving: null, kcal: 220, protein_g: 10, carbs_g: 25, fat_g: 8 });
    const res = await search.GET(req("/api/foods/search?q=%20dal%20"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const body = await res.json();
    const items = body.items.map((i: FoodItem) => [i.source, i.name]);
    expect(items[0]).toEqual(["builtin", "Dal tadka"]);
    expect(items.filter(([s]: [string]) => s !== "builtin")).toEqual([
      ["custom", "Dal tadka (home)"],
      ["usda", "Dal"],
    ]);
    expect(body.unavailable).toEqual(["off"]);
    expect(providers.cachedSearchUsda).toHaveBeenCalledWith("dal");
  });

  it("rate-limits each user to 30 lookups a minute", async () => {
    fixedUser = "busy-user";
    const statuses: number[] = [];
    for (let i = 0; i < 31; i++) statuses.push((await search.GET(req("/api/foods/search?q=dal"))).status);
    expect(statuses.slice(0, 30).every((s) => s === 200)).toBe(true);
    const last = await search.GET(req("/api/foods/search?q=dal"));
    expect(last.status).toBe(429);
    expect(Number(last.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("escapes LIKE wildcards in the my-foods filter", async () => {
    await search.GET(req("/api/foods/search?q=50%25"));
    expect(ilike).toHaveBeenCalledWith("name", "%50\\%%");
  });
});

describe("GET /api/foods/[source]/[id]", () => {
  it("requires sign-in", async () => {
    signedIn = false;
    expect((await detailCall("usda", "2707427")).status).toBe(401);
  });

  it("rejects unknown sources and malformed ids without calling out", async () => {
    expect((await detailCall("custom", "1")).status).toBe(400);
    expect((await detailCall("usda", "12ab")).status).toBe(400);
    expect((await detailCall("off", "123")).status).toBe(400);
    expect(providers.cachedOffProduct).not.toHaveBeenCalled();
  });

  it("returns the food, or 404 with a barcode-specific message", async () => {
    const ok = await detailCall("usda", "2707427");
    expect((await ok.json()).item.name).toBe("Dal");
    const missing = await detailCall("off", "8901058000291");
    expect(missing.status).toBe(404);
    expect((await missing.json()).error).toMatch(/barcode/);
  });

  it("returns 502 when the source is down", async () => {
    providers.cachedUsdaFood.mockRejectedValueOnce(new Error("USDA 503"));
    expect((await detailCall("usda", "1")).status).toBe(502);
  });
});
