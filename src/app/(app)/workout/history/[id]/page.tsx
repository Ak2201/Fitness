import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowDownRight, ArrowLeft, ArrowUpRight, Pencil, Repeat, Trophy } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Confetti } from "@/components/workout/Confetti";
import { DeleteWorkout } from "@/components/workout/DeleteWorkout";
import { RoutineUpdatePrompt, SaveAsRoutine } from "@/components/workout/routines/AfterWorkout";
import { requireUser } from "@/lib/auth/session";
import { formatVolume } from "@/lib/units";
import { getUnits } from "@/lib/units/queries";
import { getExerciseHistory, getExerciseInfo, getPreviousVolume, getWorkoutWithSets, type WorkoutSet } from "@/lib/workouts/queries";
import { markRecords, RECORD_LABELS, type RecordKind } from "@/lib/workouts/records";
import { getPerformed, getRoutine, getRoutineLibrary } from "@/lib/workouts/routineQueries";
import { describeDiff, diffRoutine } from "@/lib/workouts/routines";
import { formatSet, type TrackingType } from "@/lib/workouts/tracking";
import { formatElapsed, liveStats } from "@/lib/workouts/viewModel";
import { repeatWorkout } from "../../actions";

export const metadata: Metadata = { title: "Workout summary" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fmtDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const TYPE_TAG: Record<string, string> = { warmup: "W", drop: "D", failure: "F" };
const values = (s: WorkoutSet) => ({ weightKg: s.weight_kg, reps: s.reps, durationSeconds: s.duration_seconds, distanceM: s.distance_m });
const targetOf = (s: WorkoutSet) => ({ weightKg: s.target_weight_kg, reps: s.target_reps, durationSeconds: s.target_duration_seconds, distanceM: s.target_distance_m });
const hasTarget = (s: WorkoutSet) => s.target_reps !== null || s.target_duration_seconds !== null || s.target_distance_m !== null;

/** What changed against the routine this workout came from (empty when nothing did). */
async function routineChanges(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], workoutId: string, routineId: string) {
  const [done, routine] = await Promise.all([getPerformed(supabase, workoutId), getRoutine(supabase, routineId)]);
  if (!done || !routine || done.performed.length === 0) return null;
  const diff = diffRoutine(routine.exercises, done.performed);
  if (!diff.changed) return null;
  const names = await getExerciseInfo(supabase, [...new Set([...routine.exercises.map((e) => e.exerciseSlug), ...done.performed.map((p) => p.exerciseSlug)])]);
  return { name: routine.name, lines: describeDiff(diff, (slug) => names(slug)?.name ?? slug) };
}

export default function HistoryPage({ params, searchParams }: PageProps<"/workout/history/[id]">) {
  return (
    <div className="grid gap-5">
      <Link href="/workout" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Workout
      </Link>
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <HistoryContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function HistoryContent({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!UUID.test(id)) notFound();
  const justFinished = sp.done === "1";
  const { supabase, userId } = await requireUser();
  const data = await getWorkoutWithSets(supabase, id);
  if (!data) notFound();
  const { workout, sets } = data;
  if (!workout.finished_at) redirect(`/workout/log/${id}`);

  // Exercises in the workout's order (it can be changed during or after the workout), then any stray sets.
  const { data: order } = await supabase.from("workout_exercises").select("exercise_slug, position").eq("workout_log_id", id).order("position").order("id");
  const logged = new Set(sets.map((s) => s.exercise_slug));
  const slugs = [...new Set([...(order ?? []).map((o) => o.exercise_slug).filter((s) => logged.has(s)), ...sets.map((s) => s.exercise_slug)])];
  const [{ bests }, info, previous, units, library, routineChange] = await Promise.all([
    getExerciseHistory(supabase, slugs, id, 1, workout.started_at),
    getExerciseInfo(supabase, slugs),
    getPreviousVolume(supabase, workout.name, workout.started_at),
    getUnits(supabase, userId),
    getRoutineLibrary(supabase),
    justFinished && workout.routine_id ? routineChanges(supabase, id, workout.routine_id) : null,
  ]);
  const typeOf = (slug: string): TrackingType => info(slug)?.trackingType ?? "weight_reps";

  const stats = liveStats(sets.map((s) => ({ ...values(s), setType: s.set_type, trackingType: typeOf(s.exercise_slug) })));
  const seconds = workout.duration_seconds ?? Math.round((Date.parse(workout.finished_at) - Date.parse(workout.started_at)) / 1000);
  const recordsBySet = new Map<string, RecordKind[]>();
  const records: { slug: string; kinds: Set<RecordKind> }[] = [];
  for (const slug of slugs) {
    const list = sets.filter((s) => s.exercise_slug === slug);
    const marks = markRecords(list.map((s) => ({ ...values(s), setType: s.set_type })), bests.get(slug), typeOf(slug));
    list.forEach((s, i) => recordsBySet.set(s.id, marks[i]));
    const kinds = new Set(marks.flat());
    if (kinds.size) records.push({ slug, kinds });
  }
  const delta = previous ? stats.volumeKg - previous.volumeKg : null;
  const name = (slug: string) => info(slug)?.name ?? slug;

  return (
    <div className="grid gap-5">
      {justFinished && <Confetti />}
      <header className={justFinished ? "animate-slide-up" : undefined}>
        {justFinished && <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">Workout complete. Nice work!</p>}
        <p className="text-sm text-muted-foreground">{fmtDate(workout.performed_on)}</p>
        <div className="flex items-start justify-between gap-2">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            {workout.name} {workout.is_deload && <Badge variant="secondary">Deload</Badge>}
          </h1>
          <Link
            href={`/workout/history/${workout.id}/edit`}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium hover:bg-muted"
          >
            <Pencil className="size-4" aria-hidden /> Edit
          </Link>
        </div>
      </header>

      <dl className="grid grid-cols-3 gap-3">
        {[
          ["Duration", seconds > 0 && seconds < 86400 ? formatElapsed(seconds) : "–"],
          ["Volume", formatVolume(stats.volumeKg, units.weight)],
          ["Sets", String(stats.setsDone)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border bg-card p-3">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="text-lg font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      {delta !== null && previous && (
        <p className="flex items-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm">
          {delta >= 0 ? <ArrowUpRight className="size-4 text-emerald-600" aria-hidden /> : <ArrowDownRight className="size-4 text-amber-600" aria-hidden />}
          <span>
            {delta >= 0 ? "+" : "−"}
            {formatVolume(Math.abs(delta), units.weight)} volume vs last {workout.name} ({formatVolume(previous.volumeKg, units.weight)})
          </span>
        </p>
      )}

      {records.length > 0 && (
        <section className={`rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 ${justFinished ? "animate-slide-up" : ""}`}>
          <h2 className="flex items-center gap-2 font-semibold">
            <Trophy className="animate-trophy size-5 text-amber-500" aria-hidden /> {records.length === 1 ? "New personal record" : `${records.length} new personal records`}
          </h2>
          <ul className="mt-2 grid gap-1.5 text-sm">
            {records.map((r) => (
              <li key={r.slug}>
                <span className="font-medium">{name(r.slug)}</span>
                <span className="text-muted-foreground"> · {[...r.kinds].map((k) => RECORD_LABELS[k]).join(", ")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="grid gap-3">
        {slugs.map((slug) => {
          let n = 0;
          return (
            <div key={slug} className="rounded-xl border bg-card">
              <h2 className="border-b px-4 py-2.5 font-semibold text-brand-text">
                <Link href={`/workout/exercises/${slug}`} className="hover:underline">
                  {name(slug)}
                </Link>
              </h2>
              <ol className="divide-y text-sm">
                {sets
                  .filter((s) => s.exercise_slug === slug)
                  .map((s) => {
                    const tag = TYPE_TAG[s.set_type] ?? String(++n);
                    const rec = recordsBySet.get(s.id) ?? [];
                    return (
                      <li key={s.id} className="flex items-center justify-between gap-2 px-4 py-2 tabular-nums">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          Set {tag}
                          {rec.length > 0 && <Trophy className="size-3.5 text-amber-500" aria-label={rec.map((k) => RECORD_LABELS[k]).join(", ")} />}
                        </span>
                        <span>
                          {formatSet(typeOf(slug), values(s), units)}
                          {hasTarget(s) && (
                            <span className="text-muted-foreground">
                              {" "}
                              (target{" "}
                              {typeOf(slug) === "weight_reps" && s.target_weight_kg === null
                                ? `${s.target_reps} reps`
                                : formatSet(typeOf(slug), targetOf(s), units, { compact: true })}
                              )
                            </span>
                          )}
                          {s.rpe !== null && <span className="text-muted-foreground"> @ {s.rpe}</span>}
                        </span>
                      </li>
                    );
                  })}
              </ol>
            </div>
          );
        })}
      </section>

      {workout.notes && <p className="rounded-xl border bg-card p-4 text-sm">{workout.notes}</p>}

      {routineChange && routineChange.lines.length > 0 && (
        <RoutineUpdatePrompt
          workoutId={workout.id}
          routineName={routineChange.name}
          changes={routineChange.lines}
        />
      )}

      <SaveAsRoutine workoutId={workout.id} defaultName={workout.name} folders={library.folders} />
      <form action={repeatWorkout}>
        <input type="hidden" name="id" value={workout.id} />
        <Button type="submit" variant="outline" className="h-12 w-full">
          <Repeat aria-hidden /> Repeat this workout
        </Button>
      </form>
      <DeleteWorkout workoutId={workout.id} name={workout.name} />
    </div>
  );
}
