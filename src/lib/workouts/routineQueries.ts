import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { markAvoided } from "@/lib/training/avoid";
import { markUnavailable } from "@/lib/training/equipment";
import { EXERCISES } from "@/lib/training/library";
import { customDemo } from "@/lib/exercises/images";
import { getCustomExerciseDemos } from "@/lib/exercises/imageUrls.server";
import { getUnits } from "@/lib/units/queries";
import type { Database } from "@/types/database";
import { getAllCustomExercises } from "./queries";
import type { SetType } from "./records";
import { parseRoutineSets, performedExercises, type RoutineExercise } from "./routines";
import { getWorkoutSettings } from "./settingsQueries";
import { asTrackingType, type TrackingType } from "./tracking";

type Client = SupabaseClient<Database>;

export interface RoutineFolder {
  id: string;
  name: string;
  position: number;
}

export interface RoutineSummary {
  id: string;
  name: string;
  notes: string | null;
  folderId: string | null;
  position: number;
  exercises: { slug: string; sets: number }[];
}

export interface RoutineDetail {
  id: string;
  name: string;
  notes: string | null;
  folderId: string | null;
  exercises: RoutineExercise[];
}

const byPosition = <T extends { position: number; created_at: string }>(a: T, b: T) => a.position - b.position || (a.created_at < b.created_at ? -1 : 1);

/** The user's folders and routines (RLS: their own), each in display order. */
export async function getRoutineLibrary(supabase: Client): Promise<{ folders: RoutineFolder[]; routines: RoutineSummary[] }> {
  const [{ data: folders }, { data: routines }] = await Promise.all([
    supabase.from("routine_folders").select("id, name, position, created_at"),
    supabase.from("routines").select("id, name, notes, folder_id, position, created_at, routine_exercises(exercise_slug, position, sets)"),
  ]);
  return {
    folders: [...(folders ?? [])].sort(byPosition).map((f) => ({ id: f.id, name: f.name, position: f.position })),
    routines: [...(routines ?? [])].sort(byPosition).map((r) => ({
      id: r.id,
      name: r.name,
      notes: r.notes,
      folderId: r.folder_id,
      position: r.position,
      exercises: [...(r.routine_exercises ?? [])]
        .sort((a, b) => a.position - b.position)
        .map((e) => ({ slug: e.exercise_slug, sets: Array.isArray(e.sets) ? e.sets.length : 0 })),
    })),
  };
}

/** One routine with its exercises and sets, or null if it isn't the user's. */
export async function getRoutine(supabase: Client, id: string): Promise<RoutineDetail | null> {
  const { data: routine } = await supabase.from("routines").select("id, name, notes, folder_id").eq("id", id).maybeSingle();
  if (!routine) return null;
  const { data: rows } = await supabase
    .from("routine_exercises")
    .select("exercise_slug, position, superset_group, rest_seconds, notes, sets")
    .eq("routine_id", id)
    .order("position");
  return {
    id: routine.id,
    name: routine.name,
    notes: routine.notes,
    folderId: routine.folder_id,
    exercises: (rows ?? []).map((r) => ({
      exerciseSlug: r.exercise_slug,
      supersetGroup: r.superset_group,
      restSeconds: r.rest_seconds,
      notes: r.notes,
      sets: parseRoutineSets(r.sets),
    })),
  };
}

/** What was done in a workout (exercises with logged sets, in order), for diffing and saving as a routine. */
export async function getPerformed(supabase: Client, workoutId: string) {
  const [{ data: workout }, { data: rows }, { data: sets }] = await Promise.all([
    supabase.from("workout_logs").select("id, name, routine_id, finished_at").eq("id", workoutId).maybeSingle(),
    supabase
      .from("workout_exercises")
      .select("position, exercise_slug, superset_group, rest_seconds, notes, rep_min, rep_max")
      .eq("workout_log_id", workoutId)
      .order("position"),
    supabase
      .from("workout_sets")
      .select("exercise_slug, set_number, set_type, weight_kg, reps, duration_seconds, distance_m")
      .eq("workout_log_id", workoutId)
      .order("set_number"),
  ]);
  if (!workout) return null;
  const num = (v: number | string | null) => (v === null ? null : Number(v));
  return {
    workout,
    performed: performedExercises({
      rows: rows ?? [],
      sets: (sets ?? []).map((s) => ({
        ...s,
        set_type: (["warmup", "normal", "drop", "failure"].includes(s.set_type) ? s.set_type : "normal") as SetType,
        weight_kg: num(s.weight_kg),
        distance_m: num(s.distance_m),
      })),
    }),
  };
}

/** What the routine editor needs: the exercise list (library + custom), each one's tracking type, folders and units. */
export async function getEditorData(supabase: Client, userId: string) {
  // Archived custom exercises stay in the list (flagged) so routines that still use them keep their name and
  // tracking type; the picker hides flagged ones.
  const [custom, { folders }, units, settings, demos] = await Promise.all([
    getAllCustomExercises(supabase),
    getRoutineLibrary(supabase),
    getUnits(supabase, userId),
    getWorkoutSettings(supabase, userId), // Phase 16: avoided exercises are badged in the picker
    getCustomExerciseDemos(supabase), // Phase 17: your own pictures in the picker
  ]);
  // Phase 19: marked when they need equipment you don't have (the replace picker's "Only what I have").
  const library = markUnavailable(
    markAvoided(
      [
        ...custom.map((c) => ({ slug: c.slug, name: c.name, primaryMuscle: c.primary_muscle, equipment: c.equipment, custom: true, archived: Boolean(c.archived_at), ...customDemo(c, demos) })),
        ...EXERCISES.map((e) => ({ slug: e.slug, name: e.name, primaryMuscle: e.primaryMuscle, equipment: e.equipment })),
      ],
      settings.avoidExercises,
    ),
    settings.equipment.items,
  );
  const types: Record<string, TrackingType> = Object.fromEntries([
    ...EXERCISES.map((e) => [e.slug, e.trackingType] as const),
    ...custom.map((c) => [c.slug, asTrackingType(c.tracking_type)] as const),
  ]);
  return { library, types, folders, units };
}
