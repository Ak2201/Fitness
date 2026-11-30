import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BookOpen, ChevronRight, Dumbbell } from "lucide-react";
import { ComingSoon } from "@/components/ComingSoon";
import { PageSkeleton } from "@/components/PageSkeleton";
import { CardioPlanCard } from "@/components/training/CardioPlanCard";
import { GenerateScheduleForm } from "@/components/training/GenerateScheduleForm";
import { WeekList } from "@/components/training/WeekList";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { getLatestPlan } from "@/lib/plans/queries";
import { sessionMinutes, SPLIT_LABELS, toWeekDays, type SplitId } from "@/lib/training";
import { getProgramForPlan } from "@/lib/training/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Workout" };

export default function WorkoutPage() {
  return (
    <div className="grid gap-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Workout</h1>
        <Link href="/workout/exercises" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-9")}>
          <BookOpen aria-hidden /> Exercises
        </Link>
      </div>
      <Suspense fallback={<PageSkeleton hero={false} cards={4} />}>
        <WorkoutContent />
      </Suspense>
    </div>
  );
}

async function WorkoutContent() {
  const { supabase, userId } = await requireUser();
  const plan = await getLatestPlan(supabase, userId);
  if (!plan) {
    return (
      <Link href="/onboarding" className="flex items-center justify-between rounded-xl border bg-card px-4 py-4 font-medium">
        Set up your plan to get a workout schedule <ChevronRight className="size-4" aria-hidden />
      </Link>
    );
  }

  const loaded = await getProgramForPlan(supabase, plan.id);
  if (!loaded) return <GenerateScheduleForm planId={plan.id} />;

  const week = toWeekDays(
    loaded.sessions.map((s) => ({ ...s, exerciseCount: s.exercises.length, minutes: sessionMinutes(s.exercises) })),
    loaded.program.cardio_plan,
  );

  return (
    <>
      <section className="grid gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">This week</h2>
          <p className="text-sm text-muted-foreground">
            {SPLIT_LABELS[loaded.program.split as SplitId] ?? loaded.program.split}
          </p>
        </div>
        <WeekList days={week} />
        <p className="text-sm text-muted-foreground">
          Tap a session to see its exercises. Every {loaded.program.deload_every_weeks}th week is a lighter deload week.
        </p>
      </section>

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">Cardio</h2>
        <CardioPlanCard plan={loaded.program.cardio_plan} />
      </section>

      <ComingSoon
        icon={Dumbbell}
        title="Live session logging"
        phase={4}
        description="Log weight, reps and RPE per set, with last session's numbers next to today's targets."
      />
    </>
  );
}
