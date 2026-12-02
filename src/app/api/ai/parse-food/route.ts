import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { NextRequest } from "next/server";
import { getAnthropic } from "@/lib/ai/client";
import { AI_BETAS, AI_DECLINED, AI_FAILED, AI_MODEL, AI_NOT_CONFIGURED, aiConfigured } from "@/lib/ai/config";
import { buildMatchedItem, FoodParseOutput, parsedFoodSchema, parseFoodRequestSchema } from "@/lib/ai/parseFood";
import { PARSE_FOOD_SYSTEM } from "@/lib/ai/prompts";
import { recordUsage, takeQuota } from "@/lib/ai/quota";
import { getApiUser } from "@/lib/auth/session";
import { json } from "@/lib/food/api";
import { customFoodToItem, escapeLike } from "@/lib/food/custom";
import { cachedSearchOff, cachedSearchUsda } from "@/lib/food/providers";
import { builtinToItem, searchBuiltin } from "@/lib/food/builtin";
import { BUILTIN_FOODS } from "@/lib/food/builtinData";
import { searchAllSources } from "@/lib/food/search";

/**
 * POST { text } → { items: MatchedItem[] }. The model only splits the text into items; matching to
 * foods and servings happens in code, and nothing is saved here (the user confirms first).
 */
export async function POST(request: NextRequest) {
  const user = await getApiUser();
  if (!user) return json({ error: "Sign in first." }, 401);
  if (!aiConfigured()) return json({ error: AI_NOT_CONFIGURED }, 503);

  const body = parseFoodRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return json({ error: body.error.issues[0].message }, 400);

  const usageId = await takeQuota(user.supabase, "parse_food");
  if (!usageId) return json({ error: "You've reached the limit for typed food logging for now. Try again later." }, 429);

  let items;
  try {
    const response = await getAnthropic().beta.messages.parse({
      model: AI_MODEL,
      max_tokens: 4000,
      betas: AI_BETAS,
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(FoodParseOutput) },
      system: PARSE_FOOD_SYSTEM,
      messages: [{ role: "user", content: body.data.text }],
    });
    await recordUsage(user.supabase, usageId, response.usage);
    if (response.stop_reason === "refusal") return json({ error: AI_DECLINED }, 422);
    const checked = parsedFoodSchema.safeParse(response.parsed_output);
    if (!checked.success) return json({ error: AI_FAILED }, 502);
    items = checked.data.items;
  } catch (e) {
    // Log only the error class and status, never the user's text.
    console.error("[ai/parse-food] failed", e instanceof Anthropic.APIError ? e.status : e instanceof Error ? e.name : "unknown");
    return json({ error: AI_FAILED }, 502);
  }

  const matched = await Promise.all(
    items.map(async (item) => {
      const [{ data: mine }, result] = await Promise.all([
        user.supabase.from("custom_foods").select("*").ilike("name", `%${escapeLike(item.name)}%`).limit(3),
        searchAllSources(item.searchQuery, {
          usda: cachedSearchUsda,
          off: cachedSearchOff,
          custom: [],
          builtin: searchBuiltin(item.searchQuery, BUILTIN_FOODS, 3).map(builtinToItem),
        }),
      ]);
      return buildMatchedItem(item, [...(mine ?? []).map(customFoodToItem), ...result.items]);
    }),
  );
  return json({ items: matched });
}
