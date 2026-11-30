import type { NextRequest } from "next/server";
import { getApiUser } from "@/lib/auth/session";
import { foodLookupLimiter, json, tooMany, unauthorized } from "@/lib/food/api";
import { cachedOffProduct, cachedUsdaFood } from "@/lib/food/providers";

/**
 * GET /api/foods/usda/2707427 or /api/foods/off/8901058000290 (also the barcode lookup)
 * → full food with serving sizes. Signed-in users only.
 */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/foods/[source]/[id]">) {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limit = foodLookupLimiter(user.userId);
  if (!limit.ok) return tooMany(limit.retryAfterSeconds);

  const { source, id } = await ctx.params;
  const valid = (source === "usda" && /^\d{1,10}$/.test(id)) || (source === "off" && /^\d{6,14}$/.test(id));
  if (!valid) return json({ error: "Unknown food." }, 400);

  try {
    const item = source === "usda" ? await cachedUsdaFood(id) : await cachedOffProduct(id);
    if (!item) return json({ error: source === "off" ? "No product found for that barcode." : "Food not found." }, 404);
    return json({ item });
  } catch {
    return json({ error: "That food database isn't responding. Try again shortly." }, 502);
  }
}
