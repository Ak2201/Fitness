"use server";

import { requireUser } from "@/lib/auth/session";
import { getUserToday } from "@/lib/time/server";
import { makeWeighInSchema } from "@/lib/validation/metrics";
import { idSchema } from "@/lib/validation/workout";

export type ActionResult = { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> };

/** Saves a weigh-in; one per day, so saving the same date again replaces it. */
export async function saveWeighIn(input: unknown): Promise<ActionResult> {
  const { supabase, userId } = await requireUser();
  const parsed = makeWeighInSchema(await getUserToday()).safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { ok: false, error: "Please check the highlighted fields.", fieldErrors };
  }
  const { error } = await supabase
    .from("body_metrics")
    .upsert(
      { user_id: userId, measured_on: parsed.data.date, weight_kg: parsed.data.weightKg, body_fat_pct: parsed.data.bodyFatPct },
      { onConflict: "user_id,measured_on" },
    );
  if (error) {
    console.error("[progress] saveWeighIn failed", error.code ?? "unknown");
    return { ok: false, error: "Couldn't save that. Please try again." };
  }
  return { ok: true };
}

export async function deleteWeighIn(input: unknown): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Unknown entry." };
  const { error } = await supabase.from("body_metrics").delete().eq("id", parsed.data.id);
  if (error) {
    console.error("[progress] deleteWeighIn failed", error.code ?? "unknown");
    return { ok: false, error: "Couldn't delete that. Please try again." };
  }
  return { ok: true };
}
