import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { EXPERIENCE_LEVELS } from "@/lib/validation/onboarding";
import type { Level } from "@/lib/training/library";
import { buildQuickWorkout, type QuickContext, type QuickWorkout } from "@/lib/training/quick";
import { FINISHER_TYPES, type FinisherType, type QuickChoices } from "@/lib/training/quickChoices";
import type { Database } from "@/types/database";
import { muscleRecovery } from "./recovery";
import { getRecoverySets } from "./recoveryQueries";
import { getWorkoutSettings } from "./settingsQueries";

type Client = SupabaseClient<Database>;

const isLevel = (v: unknown): v is Level => (EXPERIENCE_LEVELS as readonly unknown[]).includes(v);

/**
 * Everything a quick workout depends on, read from the user's own rows (RLS): level, saved equipment, avoid list and
 * which muscles the recovery map shows as not ready (anything not "fresh").
 */
export async function quickContext(supabase: Client, userId: string, now = new Date()): Promise<QuickContext> {
  const [{ data: profile }, settings, sets] = await Promise.all([
    supabase.from("profiles").select("experience_level").eq("id", userId).maybeSingle(),
    getWorkoutSettings(supabase, userId),
    getRecoverySets(supabase, now),
  ]);
  return {
    level: isLevel(profile?.experience_level) ? profile.experience_level : "beginner",
    items: settings.equipment.items,
    avoid: settings.avoidExercises,
    notReady: muscleRecovery(sets, now)
      .muscles.filter((m) => m.status !== "fresh")
      .map((m) => m.muscle),
  };
}

/** Builds the quick workout on the server from validated choices (used for both the preview and the start). */
export async function buildQuickFor(supabase: Client, userId: string, choices: QuickChoices): Promise<QuickWorkout> {
  return buildQuickWorkout(choices, await quickContext(supabase, userId));
}

/** Finisher types to offer: your plan's cardio types that make a finisher, else all of them. */
export async function finisherTypesFor(supabase: Client, userId: string): Promise<FinisherType[]> {
  const { data } = await supabase.from("plans").select("cardio_types").eq("user_id", userId).order("version", { ascending: false }).limit(1).maybeSingle();
  const mine = FINISHER_TYPES.filter((t) => (data?.cardio_types ?? []).includes(t));
  return mine.length ? mine : [...FINISHER_TYPES];
}
