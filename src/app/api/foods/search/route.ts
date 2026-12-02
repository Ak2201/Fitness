import type { NextRequest } from "next/server";
import { getApiUser } from "@/lib/auth/session";
import { foodLookupLimiter, json, tooMany, unauthorized } from "@/lib/food/api";
import { customFoodToItem, escapeLike } from "@/lib/food/custom";
import { cachedSearchOff, cachedSearchUsda } from "@/lib/food/providers";
import { builtinToItem, searchBuiltin } from "@/lib/food/builtin";
import { BUILTIN_FOODS } from "@/lib/food/builtinData";
import { searchAllSources } from "@/lib/food/search";
import { searchQuerySchema } from "@/lib/validation/food";

/** GET /api/foods/search?q=dal → { items, unavailable }. Signed-in users only. */
export async function GET(request: NextRequest) {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limit = foodLookupLimiter(user.userId);
  if (!limit.ok) return tooMany(limit.retryAfterSeconds);

  const parsed = searchQuerySchema.safeParse(request.nextUrl.searchParams.get("q") ?? "");
  if (!parsed.success) return json({ error: parsed.error.issues[0].message }, 400);
  const q = parsed.data;

  const { data: mine } = await user.supabase
    .from("custom_foods")
    .select("*")
    .ilike("name", `%${escapeLike(q)}%`)
    .order("name")
    .limit(10);

  const result = await searchAllSources(q, {
    usda: cachedSearchUsda,
    off: cachedSearchOff,
    custom: (mine ?? []).map(customFoodToItem),
    builtin: searchBuiltin(q, BUILTIN_FOODS, 10).map(builtinToItem),
  });
  return json(result);
}
