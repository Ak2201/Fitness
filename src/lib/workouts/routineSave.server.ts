import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getExerciseInfo } from "./queries";
import { cleanRoutineSets, toSaveRoutinePayload, type RoutineExercise } from "./routines";
import type { TrackingType } from "./tracking";

type Client = SupabaseClient<Database>;

/**
 * Creates a routine through save_routine() (one transaction), with each exercise's sets cleaned for its
 * tracking type. For the share and Explore copies; the routine editor keeps its own path in actions.ts.
 */
export async function createRoutine(
  supabase: Client,
  r: { name: string; notes: string | null; folderId: string | null; exercises: readonly RoutineExercise[] },
  /** Tracking types already known (e.g. custom exercises created a moment ago), so they needn't be read back. */
  known: ReadonlyMap<string, TrackingType> = new Map(),
): Promise<{ ok: true; id: string } | { ok: false; code: string | undefined }> {
  const info = await getExerciseInfo(supabase, r.exercises.map((e) => e.exerciseSlug).filter((s) => !known.has(s)));
  const typeOf = (slug: string) => known.get(slug) ?? info(slug)?.trackingType ?? "weight_reps";
  const exercises = r.exercises.map((e) => ({ ...e, sets: cleanRoutineSets(typeOf(e.exerciseSlug), e.sets) }));
  const { data, error } = await supabase.rpc("save_routine", {
    p_id: null as unknown as string,
    p_name: r.name.slice(0, 60),
    p_notes: (r.notes || null) as string,
    p_folder_id: r.folderId as string,
    p_exercises: toSaveRoutinePayload(exercises) as never,
  });
  if (error || !data) return { ok: false, code: error?.code };
  return { ok: true, id: data };
}
