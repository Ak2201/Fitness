import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/PageSkeleton";
import type { PickerExercise } from "@/components/workout/ExercisePicker";
import { WorkoutLogger } from "@/components/workout/WorkoutLogger";
import { PlateauHintsProvider } from "@/components/workout/PlateauHint";
import { UserPlateSettings } from "@/components/workout/UserPlateSettings";
import { requireUser } from "@/lib/auth/session";
import { markAvoided } from "@/lib/training/avoid";
import { markUnavailable } from "@/lib/training/equipment";
import { keptAvoided } from "@/lib/training/avoidSwap";
import { getPlateauHints } from "@/lib/training/plateauQueries.server";
import { getUserToday } from "@/lib/time/server";
import { EXERCISES } from "@/lib/training/library";
import { getUnits } from "@/lib/units/queries";
import { getCustomExercises, getExerciseHistory, getExerciseInfo, getExercisePrefs, getRecentExerciseSlugs, getWorkoutWithSets } from "@/lib/workouts/queries";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries";
import { getRecentPlaces } from "@/lib/workouts/placeQueries";
import { buildLoggerExercises } from "@/lib/workouts/viewModel";
import { customDemo } from "@/lib/exercises/images";
import { getCustomExerciseDemos } from "@/lib/exercises/imageUrls.server";

export const metadata: Metadata = { title: "Workout in progress" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function LogPage({ params }: PageProps<"/workout/log/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton variant="logger" />}>
      {/* Your plates and bars for the plate calculator (More → Workout settings). */}
      <UserPlateSettings>
        <LogContent params={params} />
      </UserPlateSettings>
    </Suspense>
  );
}

async function LogContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, userId } = await requireUser();
  const data = await getWorkoutWithSets(supabase, id); // RLS: own workouts only
  if (!data) notFound();
  const { workout, sets } = data;
  if (workout.finished_at) redirect(`/workout/history/${id}`);

  const [{ data: rows }, custom, units, recent, settings, recentPlaces, demos] = await Promise.all([
    supabase.from("workout_exercises").select("*").eq("workout_log_id", id).order("position").order("id"),
    getCustomExercises(supabase),
    getUnits(supabase, userId),
    getRecentExerciseSlugs(supabase),
    getWorkoutSettings(supabase, userId),
    getRecentPlaces(supabase), // Phase 16: "Where" chips on the finish sheet
    getCustomExerciseDemos(supabase), // Phase 17: your own pictures in the picker
  ]);
  const slugs = [...new Set([...(rows ?? []).map((r) => r.exercise_slug), ...sets.map((s) => s.exercise_slug)])];
  // "Previous" from the same routine when that's the setting and this workout came from a routine.
  const routineId = settings.previousFrom === "routine" ? workout.routine_id : null;
  const [{ history, bests }, info, prefs] = await Promise.all([
    getExerciseHistory(supabase, slugs, id, 4, undefined, { routineId }),
    getExerciseInfo(supabase, slugs),
    getExercisePrefs(supabase, slugs),
  ]);
  const exercises = buildLoggerExercises({ rows: rows ?? [], saved: sets, history, bests, info, prefs });
  // Phase 16: plateau hints, worked out from the user's own finished workouts.
  const plateauHints = await getPlateauHints(supabase, {
    slugs,
    workoutId: id,
    today: await getUserToday(),
    avoid: settings.avoidExercises,
    trackingType: (slug) => info(slug)?.trackingType ?? "weight_reps",
  });

  // Phase 17: plan-session exercises still on the avoid list (usually: no similar swap at start) get a small note.
  let avoided: string[] = [];
  if (workout.session_id && settings.avoidExercises.length > 0) {
    const { data: sessionRows } = await supabase.from("program_exercises").select("exercise_slug").eq("session_id", workout.session_id);
    avoided = keptAvoided({ workoutSlugs: slugs, sessionSlugs: (sessionRows ?? []).map((r) => r.exercise_slug), avoid: settings.avoidExercises });
  }

  // Phase 16: exercises on the avoid list get an "Avoided" badge in the picker.
  // Phase 19: ones that need equipment you don't have are marked; the replace picker hides them ("Only what I have").
  const library: PickerExercise[] = markUnavailable(
    markAvoided(
      [
        ...custom.map((c) => ({ slug: c.slug, name: c.name, primaryMuscle: c.primary_muscle, equipment: c.equipment, custom: true, ...customDemo(c, demos) })),
        ...EXERCISES.map((e) => ({ slug: e.slug, name: e.name, primaryMuscle: e.primaryMuscle, equipment: e.equipment })),
      ],
      settings.avoidExercises,
    ),
    settings.equipment.items,
  );

  return (
    <PlateauHintsProvider hints={plateauHints} avoided={avoided}>
      <WorkoutLogger
        workoutId={id}
        name={workout.name}
        startedAt={Date.parse(workout.started_at)}
        isDeload={workout.is_deload}
        exercises={exercises}
        library={library}
        units={units}
        recent={recent}
        settings={settings}
        recentPlaces={recentPlaces}
      />
    </PlateauHintsProvider>
  );
}
