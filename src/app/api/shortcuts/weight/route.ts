import { fromDbError, handleShortcut, reply } from "@/lib/shortcuts/route.server";
import { shortcutWeightSchema } from "@/lib/validation/shortcuts";

/** "Log my weight" from an iPhone Shortcut. Replaces a weight already logged that day. */
export function POST(request: Request) {
  return handleShortcut(request, shortcutWeightSchema, async (v, { db, tokenHash, today }) => {
    const date = v.date ?? (await today());
    const kg = Math.round(v.weightKg * 100) / 100;
    const { error } = await db.rpc("shortcut_log_weight", { p_token_hash: tokenHash, p_date: date, p_weight_kg: kg });
    return fromDbError(error) ?? reply(200, `Logged ${kg} kg.`);
  });
}
