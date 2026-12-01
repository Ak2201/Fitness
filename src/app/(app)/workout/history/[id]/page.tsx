import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Trophy } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/session";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import { getPreviousBests, getWorkoutWithSets } from "@/lib/workouts/queries";
import { summarizeWorkout } from "@/lib/workouts/summary";

export const metadata: Metadata = { title: "Workout summary" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fmtDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

export default function HistoryPage({ params }: PageProps<"/workout/history/[id]">) {
  return (
    <div className="grid gap-5">
      <Link href="/workout" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Workout
      </Link>
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <HistoryContent params={params} />
      </Suspense>
    </div>
  );
}

async function HistoryContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireUser();
  const data = await getWorkoutWithSets(supabase, id);
  if (!data) notFound();
  const { workout, sets } = data;
  if (!workout.finished_at) redirect(`/workout/log/${id}`);

  const slugs = [...new Set(sets.map((s) => s.exercise_slug))];
  const previous = await getPreviousBests(supabase, slugs, workout.started_at);
  const summary = summarizeWorkout(
    sets.map((s) => ({ exerciseSlug: s.exercise_slug, weightKg: s.weight_kg, reps: s.reps, isWarmup: s.set_type === "warmup" })),
    previous,
  );
  const minutes = Math.round((Date.parse(workout.finished_at) - Date.parse(workout.started_at)) / 60000);

  return (
    <div className="grid gap-5">
      <header>
        <p className="text-sm text-muted-foreground">{fmtDate(workout.performed_on)}</p>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          {workout.name} {workout.is_deload && <Badge variant="secondary">Deload</Badge>}
        </h1>
      </header>

      <dl className="grid grid-cols-3 gap-3">
        {[
          ["Sets", String(summary.workingSets)],
          ["Volume", `${summary.volumeKg.toLocaleString("en-US")} kg`],
          ["Time", minutes > 0 && minutes < 600 ? `${minutes} min` : "–"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border bg-card p-3">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="text-lg font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      {summary.records.length > 0 && (
        <section className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <Trophy className="size-4 text-amber-600" aria-hidden /> New records (estimated 1RM)
          </h2>
          <ul className="mt-2 grid gap-1 text-sm">
            {summary.records.map((r) => (
              <li key={r.exerciseSlug} className="flex justify-between gap-3">
                <span>{EXERCISES_BY_SLUG.get(r.exerciseSlug)?.name ?? r.exerciseSlug}</span>
                <span className="tabular-nums">
                  {r.e1rm} kg{r.previous !== null && <span className="text-muted-foreground"> (was {r.previous})</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="grid gap-3">
        {slugs.map((slug) => (
          <div key={slug} className="rounded-xl border bg-card">
            <h2 className="border-b px-4 py-2.5 font-medium">{EXERCISES_BY_SLUG.get(slug)?.name ?? slug}</h2>
            <ol className="divide-y text-sm">
              {sets
                .filter((s) => s.exercise_slug === slug)
                .map((s) => (
                  <li key={s.id} className="flex justify-between px-4 py-2 tabular-nums">
                    <span className="text-muted-foreground">Set {s.set_number}</span>
                    <span>
                      {s.weight_kg} kg × {s.reps}
                      {s.rpe !== null && <span className="text-muted-foreground"> @ RPE {s.rpe}</span>}
                    </span>
                  </li>
                ))}
            </ol>
          </div>
        ))}
      </section>

      {workout.notes && <p className="rounded-xl border bg-card p-4 text-sm">{workout.notes}</p>}
    </div>
  );
}
