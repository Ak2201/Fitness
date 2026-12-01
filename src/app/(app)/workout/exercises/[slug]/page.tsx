import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Trophy } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { ExerciseChart } from "@/components/workout/ExerciseChart";
import { requireUser } from "@/lib/auth/session";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import { formatDistance, formatDuration, formatVolume, formatWeight, type Units } from "@/lib/units";
import { getUnits } from "@/lib/units/queries";
import { exerciseSlugSchema } from "@/lib/validation/workout";
import { exercisePoints } from "@/lib/workouts/exerciseStats";
import { getExerciseHistory } from "@/lib/workouts/queries";
import type { ExerciseBests } from "@/lib/workouts/records";
import { asTrackingType, formatSet, TRACKING_LABELS, type TrackingType } from "@/lib/workouts/tracking";

export const metadata: Metadata = { title: "Exercise" };
const label = (s: string) => s.replace(/_/g, " ");
const fmt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** The record tiles that fit this tracking type, in the user's units. */
function bestTiles(b: ExerciseBests, type: TrackingType, units: Units): [string, string][] {
  const w = (kg: number | null, sign?: "+" | "-") => (kg === null ? "–" : formatWeight(kg, units.weight, { sign }));
  const reps = (n: number | null) => (n === null ? "–" : `${n} reps`);
  const time = (n: number | null) => (n === null ? "–" : formatDuration(n));
  const dist = (m: number | null, scale: "long" | "short" = "long") => (m === null ? "–" : formatDistance(m, units.distance, scale));
  const pace = (secPerKm: number | null) =>
    secPerKm === null ? "–" : `${formatDuration(units.distance === "km" ? secPerKm : secPerKm * 1.609344)} /${units.distance}`;
  switch (type) {
    case "weight_reps":
      return [
        ["Heaviest", w(b.heaviestKg)],
        ["Best 1RM (est.)", w(b.bestE1RM)],
        ["Best set volume", b.bestSetVolume === null ? "–" : formatVolume(b.bestSetVolume, units.weight)],
      ];
    case "bodyweight_reps":
      return [["Most reps", reps(b.mostReps)]];
    case "weighted_bodyweight":
      return [
        ["Most added", w(b.heaviestKg, "+")],
        ["Most reps", reps(b.mostReps)],
        ["Best set volume", b.bestSetVolume === null ? "–" : formatVolume(b.bestSetVolume, units.weight)],
      ];
    case "assisted_bodyweight":
      return [
        ["Least assistance", w(b.leastAssistKg, b.leastAssistKg ? "-" : undefined)],
        ["Most reps", reps(b.mostReps)],
      ];
    case "duration":
      return [["Longest time", time(b.longestSeconds)]];
    case "distance_duration":
      return [
        ["Longest distance", dist(b.longestDistanceM)],
        ["Best pace", pace(b.bestPaceSecPerKm)],
        ["Longest time", time(b.longestSeconds)],
      ];
    case "weight_distance":
      return [
        ["Heaviest", w(b.heaviestKg)],
        ["Longest distance", dist(b.longestDistanceM, "short")],
      ];
  }
}

export default function ExercisePage({ params }: PageProps<"/workout/exercises/[slug]">) {
  return (
    <div className="grid gap-5">
      <Link href="/workout/exercises" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Exercises
      </Link>
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <ExerciseContent params={params} />
      </Suspense>
    </div>
  );
}

async function ExerciseContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!exerciseSlugSchema.safeParse(slug).success) notFound();
  const { supabase, userId } = await requireUser();

  const lib = EXERCISES_BY_SLUG.get(slug);
  const custom = lib
    ? null
    : (await supabase.from("exercises").select("name, primary_muscle, equipment, instructions, tracking_type").eq("slug", slug).maybeSingle()).data;
  if (!lib && !custom) notFound();
  const ex = lib
    ? { name: lib.name, muscle: lib.primaryMuscle, equipment: lib.equipment, instructions: lib.instructions, type: lib.trackingType }
    : { name: custom!.name, muscle: custom!.primary_muscle, equipment: custom!.equipment, instructions: custom!.instructions, type: asTrackingType(custom!.tracking_type) };

  const [{ history, bests }, units] = await Promise.all([getExerciseHistory(supabase, [slug], null, 60), getUnits(supabase, userId)]);
  const sessions = history.get(slug) ?? [];
  const points = exercisePoints(sessions, ex.type);
  const best = bests.get(slug);
  const hasBest = best && Object.values(best).some((v) => v !== null);

  return (
    <div className="grid gap-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{ex.name}</h1>
        <p className="text-sm text-muted-foreground capitalize">
          {label(ex.muscle)} · {label(ex.equipment)}
          {!lib && " · your exercise"}
        </p>
        <p className="text-xs text-muted-foreground">
          Logged as: {TRACKING_LABELS[ex.type].name.toLowerCase()}
        </p>
      </header>

      {hasBest && (
        <section className="grid grid-cols-3 gap-3">
          {bestTiles(best, ex.type, units).map(([k, v]) => (
            <div key={k} className="rounded-xl border bg-card p-3">
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Trophy className="size-3 text-amber-500" aria-hidden /> {k}
              </p>
              <p className="text-base font-semibold tabular-nums">{v}</p>
            </div>
          ))}
        </section>
      )}

      <section className="grid gap-3 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Progress</h2>
        <ExerciseChart points={points} name={ex.name} trackingType={ex.type} units={units} />
      </section>

      {ex.instructions.length > 0 && (
        <section className="grid gap-2">
          <h2 className="font-semibold">How to do it</h2>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            {ex.instructions.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </section>
      )}

      <section className="grid gap-2">
        <h2 className="font-semibold">History</h2>
        {sessions.length ? (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card text-sm">
            {sessions.slice(0, 15).map((s) => (
              <li key={s.date + s.sets.length} className="flex justify-between gap-3 px-4 py-2.5">
                <span className="text-muted-foreground">{fmt(s.date)}</span>
                <span className="text-right tabular-nums">{s.sets.map((x) => formatSet(ex.type, x, units, { compact: true })).join(", ")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No sets logged yet.</p>
        )}
      </section>
    </div>
  );
}
