import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { WorkoutLogger } from "@/components/workout/WorkoutLogger";
import { requireUser } from "@/lib/auth/session";
import type { ProgressionRule } from "@/lib/training/progression";
import { getLastTimeByExercise, getWorkoutWithSets } from "@/lib/workouts/queries";
import { buildLoggerExercises } from "@/lib/workouts/viewModel";

export const metadata: Metadata = { title: "Workout in progress" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function LogPage({ params }: PageProps<"/workout/log/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton hero={false} cards={4} />}>
      <LogContent params={params} />
    </Suspense>
  );
}

async function LogContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireUser();
  const data = await getWorkoutWithSets(supabase, id); // RLS: own workouts only
  if (!data) notFound();
  const { workout, sets } = data;
  if (workout.finished_at) redirect(`/workout/history/${id}`);

  let planned: { exercise_slug: string; position: number; sets: number; rep_min: number; rep_max: number; rest_seconds: number }[] = [];
  let rule: ProgressionRule | null = null;
  if (workout.session_id) {
    const [{ data: ex }, { data: session }] = await Promise.all([
      supabase.from("program_exercises").select("*").eq("session_id", workout.session_id).order("position"),
      supabase.from("program_sessions").select("program_id").eq("id", workout.session_id).maybeSingle(),
    ]);
    planned = ex ?? [];
    if (session) {
      const { data: program } = await supabase.from("workout_programs").select("progression").eq("id", session.program_id).maybeSingle();
      rule = (program?.progression as unknown as ProgressionRule) ?? null;
    }
  }

  const slugs = [...new Set([...planned.map((p) => p.exercise_slug), ...sets.map((s) => s.exercise_slug)])];
  const lastTime = await getLastTimeByExercise(supabase, slugs, id);
  const exercises = buildLoggerExercises({ planned, saved: sets, lastTime, rule, isDeload: workout.is_deload });

  return (
    <div className="grid gap-4">
      <header>
        <p className="text-sm text-muted-foreground">Workout in progress</p>
        <h1 className="text-2xl font-semibold tracking-tight">{workout.name}</h1>
        <p className="text-sm text-muted-foreground">Each set saves when you tap ✓. You can leave and come back.</p>
      </header>
      <WorkoutLogger workoutId={id} isDeload={workout.is_deload} exercises={exercises} />
    </div>
  );
}
