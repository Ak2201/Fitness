import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowDownRight, ArrowUpRight, MapPin, Pencil, Repeat, Trophy } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { WorkoutReview } from "@/components/ai/WorkoutReview";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { StatGrid } from "@/components/ui/stat";
import { StatusMessage } from "@/components/ui/status";
import { Confetti } from "@/components/workout/Confetti";
import { DeleteWorkout } from "@/components/workout/DeleteWorkout";
import { WorkoutPhotos } from "@/components/workout/photos/WorkoutPhotos";
import { RoutineUpdatePrompt, SaveAsRoutine } from "@/components/workout/routines/AfterWorkout";
import { ShareWorkout } from "@/components/workout/share/ShareWorkout";
import { cardSurface, StatCell } from "@/components/workout/StatCell";
import { StravaSendSlot } from "@/components/strava/StravaSendSlot";
import { aiConfigured } from "@/lib/ai/config";
import { requireUser } from "@/lib/auth/session";
import { formatVolume } from "@/lib/units";
import { getUnits } from "@/lib/units/queries";
import { getExerciseHistory, getExerciseInfo, getPreviousVolume, getWorkoutWithSets, type WorkoutSet } from "@/lib/workouts/queries";
import { markRecords, RECORD_LABELS, type RecordKind } from "@/lib/workouts/records";
import { getPerformed, getRoutine, getRoutineLibrary } from "@/lib/workouts/routineQueries";
import { describeDiff, diffRoutine } from "@/lib/workouts/routines";
import { buildShareCard } from "@/lib/workouts/shareCard";
import { formatSet, type TrackingType } from "@/lib/workouts/tracking";
import { formatElapsed, liveStats } from "@/lib/workouts/viewModel";
import { cn } from "@/lib/utils";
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
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <Suspense fallback={<PageSkeleton variant="stats" />}>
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
    <>
      {justFinished && <Confetti />}
      <div className="grid gap-2">
        {justFinished && <StatusMessage tone="success">Workout complete. Nice work!</StatusMessage>}
        <PageHeader
          back={{ href: "/workout", label: "Workout" }}
          overline={fmtDate(workout.performed_on)}
          wrap
          title={
            <span className="flex flex-wrap items-center gap-2">
              {workout.name} {workout.is_deload && <Badge variant="secondary">Deload</Badge>}
            </span>
          }
          actions={
            <Link href={`/workout/history/${workout.id}/edit`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "relative after:absolute after:-inset-1")}>
              <Pencil aria-hidden /> Edit
            </Link>
          }
        />
        {workout.place && (
          <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="size-4 shrink-0" aria-hidden />
            <span className="sr-only">Where: </span>
            <span className="truncate">{workout.place}</span>
          </p>
        )}
      </div>

      <StatGrid cols={3}>
        <StatCell size="sm" label="Duration" value={seconds > 0 && seconds < 86400 ? formatElapsed(seconds) : "–"} />
        <StatCell size="sm" label="Volume" value={formatVolume(stats.volumeKg, units.weight)} />
        <StatCell size="sm" label="Sets" value={String(stats.setsDone)} />
      </StatGrid>

      {delta !== null && previous && (
        <p className={cn(cardSurface, "flex items-center gap-2 px-4 py-3 text-sm")}>
          {delta >= 0 ? <ArrowUpRight className="size-4 shrink-0 text-success-text" aria-hidden /> : <ArrowDownRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
          <span className="min-w-0 tabular-nums">
            {delta >= 0 ? "+" : "−"}
            {formatVolume(Math.abs(delta), units.weight)} volume vs last {workout.name} ({formatVolume(previous.volumeKg, units.weight)})
          </span>
        </p>
      )}

      {records.length > 0 && (
        <section className={cn("grid gap-2 rounded-xl bg-brand-soft p-4", justFinished && "animate-slide-up")}>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Trophy className="animate-trophy size-5 shrink-0 text-brand-text" aria-hidden /> {records.length === 1 ? "New personal record" : `${records.length} new personal records`}
          </h2>
          <ul className="grid gap-1.5 text-sm">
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
            <div key={slug} className={cn(cardSurface, "overflow-hidden")}>
              <h2 className="border-b border-border/70 px-4 py-3 text-[15px] leading-5 font-semibold">
                <Link href={`/workout/exercises/${slug}`} className="hover:underline">
                  {name(slug)}
                </Link>
              </h2>
              <ol className="divide-y divide-border/70 text-sm">
                {sets
                  .filter((s) => s.exercise_slug === slug)
                  .map((s) => {
                    const tag = TYPE_TAG[s.set_type] ?? String(++n);
                    const rec = recordsBySet.get(s.id) ?? [];
                    return (
                      <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-2.5 tabular-nums">
                        <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
                          Set {tag}
                          {rec.length > 0 && (
                            <Badge variant="brand">
                              <Trophy aria-label={rec.map((k) => RECORD_LABELS[k]).join(", ")} />
                            </Badge>
                          )}
                        </span>
                        <span className="min-w-0 text-right">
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

      {workout.notes && <p className={cn(cardSurface, "p-4 text-sm")}>{workout.notes}</p>}

      {/* Phase 16: "Ask coach about this workout" (numbers rebuilt on the server; hidden behind a note without an API key). */}
      <WorkoutReview workoutId={workout.id} aiEnabled={aiConfigured()} />

      <WorkoutPhotos workoutId={workout.id} />

      {routineChange && routineChange.lines.length > 0 && (
        <RoutineUpdatePrompt
          workoutId={workout.id}
          routineName={routineChange.name}
          changes={routineChange.lines}
        />
      )}

      {/* Share as an image (Phase 15): the card's text is built here, the image is drawn in the browser. */}
      <ShareWorkout
        card={buildShareCard(
          {
            name: workout.name,
            performedOn: workout.performed_on,
            durationSeconds: seconds,
            volumeKg: stats.volumeKg,
            setsDone: stats.setsDone,
            records: records.length,
            exercises: slugs.map((slug) => ({ name: name(slug), trackingType: typeOf(slug), sets: sets.filter((s) => s.exercise_slug === slug).map((s) => ({ ...values(s), setType: s.set_type })) })),
          },
          units,
        )}
      />

      {/* Strava (Phase 16): renders nothing unless Strava is set up and connected. */}
      <StravaSendSlot workoutId={workout.id} activityId={workout.strava_activity_id} justFinished={justFinished} />

      <div className="grid gap-3 min-[30rem]:grid-cols-2">
        <SaveAsRoutine workoutId={workout.id} defaultName={workout.name} folders={library.folders} />
        <form action={repeatWorkout}>
          <input type="hidden" name="id" value={workout.id} />
          <Button type="submit" variant="outline" size="lg" className="w-full">
            <Repeat aria-hidden /> Repeat this workout
          </Button>
        </form>
      </div>
      <div className="mt-4 grid">
        <DeleteWorkout workoutId={workout.id} name={workout.name} />
      </div>
    </>
  );
}
