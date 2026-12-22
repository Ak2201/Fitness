import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/PageSkeleton";
import type { PickerExercise } from "@/components/workout/ExercisePicker";
import { WorkoutEditor } from "@/components/workout/WorkoutEditor";
import { UserPlateSettings } from "@/components/workout/UserPlateSettings";
import { requireUser } from "@/lib/auth/session";
import { getUserTimeZone, getUserToday } from "@/lib/time/server";
import { markAvoided } from "@/lib/training/avoid";
import { EXERCISES } from "@/lib/training/library";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries";
import { getUnits } from "@/lib/units/queries";
import { durationMinutesOf, localParts, MAX_DURATION_SECONDS } from "@/lib/workouts/editTimes";
import { getCustomExercises, getExerciseHistory, getExerciseInfo, getWorkoutWithSets } from "@/lib/workouts/queries";
import { buildLoggerExercises } from "@/lib/workouts/viewModel";
import { customDemo } from "@/lib/exercises/images";
import { getCustomExerciseDemos } from "@/lib/exercises/imageUrls.server";
import { getRecentPlaces } from "@/lib/workouts/placeQueries";

export const metadata: Metadata = { title: "Edit workout" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function EditWorkoutPage({ params }: PageProps<"/workout/history/[id]/edit">) {
  return (
    <Suspense fallback={<PageSkeleton variant="logger" />}>
      {/* Your plates and bars for the plate calculator (More → Workout settings). */}
      <UserPlateSettings>
        <EditContent params={params} />
      </UserPlateSettings>
    </Suspense>
  );
}

async function EditContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, userId } = await requireUser();
  const data = await getWorkoutWithSets(supabase, id); // RLS: own workouts only
  if (!data) notFound();
  const { workout, sets } = data;
  if (!workout.finished_at) redirect(`/workout/log/${id}`);

  const [{ data: rows }, custom, units, today, timeZone, recentPlaces, demos] = await Promise.all([
    supabase.from("workout_exercises").select("*").eq("workout_log_id", id).order("position").order("id"),
    getCustomExercises(supabase),
    getUnits(supabase, userId),
    getUserToday(),
    getUserTimeZone(),
    getRecentPlaces(supabase), // Phase 16: "Where" chips
    getCustomExerciseDemos(supabase), // Phase 17: your own pictures in the picker
  ]);
  const slugs = [...new Set([...(rows ?? []).map((r) => r.exercise_slug), ...sets.map((s) => s.exercise_slug)])];
  // "Previous" and records compare with workouts before this one, as they did on the day.
  const [{ history, bests }, info] = await Promise.all([getExerciseHistory(supabase, slugs, id, 4, workout.started_at), getExerciseInfo(supabase, slugs)]);
  const exercises = buildLoggerExercises({ rows: rows ?? [], saved: sets, history, bests, info });

  // Phase 16: exercises on the avoid list get an "Avoided" badge in the picker.
  const library: PickerExercise[] = markAvoided(
    [
      ...custom.map((c) => ({ slug: c.slug, name: c.name, primaryMuscle: c.primary_muscle, equipment: c.equipment, custom: true, ...customDemo(c, demos) })),
      ...EXERCISES.map((e) => ({ slug: e.slug, name: e.name, primaryMuscle: e.primaryMuscle, equipment: e.equipment })),
    ],
    (await getWorkoutSettings(supabase, userId)).avoidExercises,
  );

  const elapsed = Math.round((Date.parse(workout.finished_at) - Date.parse(workout.started_at)) / 1000);
  const seconds = workout.duration_seconds ?? (elapsed > 0 && elapsed <= MAX_DURATION_SECONDS ? elapsed : 3600);
  const start = localParts(new Date(workout.started_at), timeZone);

  return (
    <WorkoutEditor
      workoutId={id}
      details={{
        name: workout.name,
        notes: workout.notes ?? "",
        // The stored workout date wins (older rows may differ from the start's local date).
        date: workout.performed_on,
        startTime: start.time,
        durationMinutes: durationMinutesOf(seconds),
        today,
        place: workout.place ?? "",
        recentPlaces,
      }}
      exercises={exercises}
      library={library}
      units={units}
    />
  );
}
