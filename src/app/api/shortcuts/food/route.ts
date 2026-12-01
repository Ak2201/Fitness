import { MEAL_LABELS, totalsFor } from "@/lib/food/nutrition";
import { fromDbError, handleShortcut, reply } from "@/lib/shortcuts/route.server";
import { shortcutFoodSchema } from "@/lib/validation/shortcuts";

/** "Quick add" from an iPhone Shortcut: calories (and optional macros) for a meal. */
export function POST(request: Request) {
  return handleShortcut(request, shortcutFoodSchema, async (v, { db, tokenHash, today }) => {
    const date = v.date ?? (await today());
    // Same rounding the app uses everywhere; one serving, so totals = per-unit values.
    const t = totalsFor({ kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat }, 1);
    const { error } = await db.rpc("shortcut_quick_add", {
      p_token_hash: tokenHash,
      p_date: date,
      p_meal: v.meal,
      p_name: v.name,
      p_kcal: t.kcal,
      p_protein: t.protein,
      p_carbs: t.carbs,
      p_fat: t.fat,
    });
    return fromDbError(error) ?? reply(200, `Added ${Math.round(t.kcal)} kcal to ${MEAL_LABELS[v.meal].toLowerCase()}.`);
  });
}
