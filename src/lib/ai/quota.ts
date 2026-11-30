import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { QUOTAS, type AiFeature } from "./config";

type Client = SupabaseClient<Database>;

/** Reserves one AI call for the user (shared across servers via Postgres). Returns the usage row id, or null when over the limit. */
export async function takeQuota(supabase: Client, feature: AiFeature): Promise<string | null> {
  const q = QUOTAS[feature];
  const { data, error } = await supabase.rpc("ai_quota_take", { p_feature: feature, p_per_hour: q.perHour, p_per_day: q.perDay });
  if (error) throw new Error(`ai_quota_take failed (${error.code})`);
  return data ?? null;
}

/** Records token usage on the reserved row (counts only, never content). */
export async function recordUsage(supabase: Client, usageId: string, usage: { input_tokens?: number | null; output_tokens?: number | null } | null | undefined) {
  if (!usage) return;
  await supabase
    .from("ai_usage")
    .update({ input_tokens: usage.input_tokens ?? 0, output_tokens: usage.output_tokens ?? 0 })
    .eq("id", usageId);
}
