import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronRight, Clock, HeartPulse, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { IconTile } from "@/components/ui/icon-tile";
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
const BACK = { href: "/workout", label: "This week" };

export default function SessionPage({ params }: PageProps<"/workout/session/[sessionId]">) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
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
      <>
        <PageHeader back={BACK} wrap overline={DAY_NAMES[session.day_of_week - 1]} title={session.name} />
        <div className="flex items-center gap-3 rounded-2xl border border-border/70 bg-card shadow-card p-4 text-sm">
          <IconTile tone="info">
            <HeartPulse />
          </IconTile>
          <p className="min-w-0">No lifting today. Take an easy 20–40 minute walk, swim or bike ride, and some light stretching.</p>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        back={BACK}
        wrap
        overline={DAY_NAMES[session.day_of_week - 1]}
        title={session.name}
        description={
          <span className="flex items-center gap-1.5 tabular-nums">
            <Clock className="size-4 shrink-0" aria-hidden /> {exercises.length} exercises · about {sessionMinutes(exercises)} min including warm-up
          </span>
        }
      />

      <StartWorkoutForm sessionId={session.id} openWorkout={open ? { id: open.id, name: open.name } : null} />

      <ol className="grid gap-3">
        {exercises.map((e) => {
          const ex = EXERCISES_BY_SLUG.get(e.exercise_slug);
          return (
            <li key={e.id} className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card">
              <div className="flex items-start gap-3 p-4">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold text-muted-foreground tabular-nums">
                  {e.position}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] leading-5 font-semibold">{ex?.name ?? e.exercise_slug}</p>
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
                  <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">rest {formatRest(e.rest_seconds)}</p>
                </div>
              </div>
              {ex && (
                <details className="group border-t border-border/70 px-4 text-sm">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-medium text-muted-foreground transition-colors duration-(--dur-fast) group-open:text-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                    <ChevronRight className="size-4 shrink-0 transition-transform duration-(--dur-base) group-open:rotate-90" aria-hidden />
                    How to do it
                  </summary>
                  <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
                    {ex.instructions.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <p className="mt-2 flex items-start gap-1.5 pb-3 text-[13px] leading-[18px] text-muted-foreground">
                    <TrendingUp className="mt-px size-4 shrink-0 text-brand-text" aria-hidden />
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

      <p className="text-[13px] leading-[18px] text-muted-foreground">
        Every {program.deload_every_weeks}th week, do about half the sets at about 90% of the weight to recover.
      </p>
    </>
  );
}
