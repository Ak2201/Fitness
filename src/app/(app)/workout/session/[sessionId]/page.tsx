import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Clock, HeartPulse, TrendingUp } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/session";
import { EXERCISES_BY_SLUG, formatRest, incrementFor, sessionMinutes } from "@/lib/training";
import { DAY_NAMES } from "@/lib/training/schedule";
import { getSession } from "@/lib/training/queries";
import { StartWorkoutForm } from "@/components/workout/StartWorkoutForm";
import { getOpenWorkout } from "@/lib/workouts/queries";
import { progressionHint } from "@/lib/training/overload";
import { getUnits } from "@/lib/units/queries";

export const metadata: Metadata = { title: "Session" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const label = (s: string) => s.replace(/_/g, " ");

export default function SessionPage({ params }: PageProps<"/workout/session/[sessionId]">) {
  return (
    <div className="grid gap-5">
      <Link href="/workout" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> This week
      </Link>
      <Suspense fallback={<PageSkeleton hero={false} cards={5} />}>
        <SessionContent params={params} />
      </Suspense>
    </div>
  );
}

async function SessionContent({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!UUID.test(sessionId)) notFound();
  const { supabase, userId } = await requireUser();
  const units = await getUnits(supabase, userId);
  const [data, open] = await Promise.all([getSession(supabase, sessionId), getOpenWorkout(supabase)]); // RLS: own rows only
  if (!data) notFound();
  const { session, exercises, program } = data;

  if (session.kind === "recovery") {
    return (
      <div className="grid gap-4">
        <header>
          <p className="text-sm text-muted-foreground">{DAY_NAMES[session.day_of_week - 1]}</p>
          <h1 className="text-2xl font-semibold tracking-tight">{session.name}</h1>
        </header>
        <div className="flex gap-3 rounded-xl border bg-card p-4 text-sm">
          <HeartPulse className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <p>No lifting today. Take an easy 20–40 minute walk, swim or bike ride, and some light stretching.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <header>
        <p className="text-sm text-muted-foreground">{DAY_NAMES[session.day_of_week - 1]}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{session.name}</h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
          <Clock className="size-4" aria-hidden /> {exercises.length} exercises · about {sessionMinutes(exercises)} min
          including warm-up
        </p>
      </header>

      <StartWorkoutForm sessionId={session.id} openWorkout={open ? { id: open.id, name: open.name } : null} />

      <ol className="grid gap-3">
        {exercises.map((e) => {
          const ex = EXERCISES_BY_SLUG.get(e.exercise_slug);
          return (
            <li key={e.id} className="rounded-xl border bg-card">
              <div className="flex items-start gap-3 p-4">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold tabular-nums">
                  {e.position}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{ex?.name ?? e.exercise_slug}</p>
                  {ex && (
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <Badge variant="secondary" className="capitalize">{label(ex.primaryMuscle)}</Badge>
                      <Badge variant="outline" className="capitalize">{label(ex.equipment)}</Badge>
                    </div>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-lg font-semibold tabular-nums">
                    {e.sets} × {e.rep_min}–{e.rep_max}
                  </p>
                  <p className="text-xs text-muted-foreground">rest {formatRest(e.rest_seconds)}</p>
                </div>
              </div>
              {ex && (
                <details className="group border-t px-4 py-3 text-sm">
                  <summary className="cursor-pointer font-medium text-muted-foreground group-open:text-foreground">
                    How to do it
                  </summary>
                  <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
                    {ex.instructions.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <p className="mt-2 flex items-center gap-1.5 text-muted-foreground">
                    <TrendingUp className="size-4" aria-hidden />
                    {progressionHint({
                      type: ex.trackingType,
                      sets: e.sets,
                      repMax: e.rep_max,
                      incrementKg: incrementFor(ex, program.progression),
                      equipment: ex.equipment,
                      units,
                    })}
                  </p>
                </details>
              )}
            </li>
          );
        })}
      </ol>

      <p className="text-sm text-muted-foreground">
        Every {program.deload_every_weeks}th week, do about half the sets at about 90% of the weight to recover.
      </p>
    </div>
  );
}
