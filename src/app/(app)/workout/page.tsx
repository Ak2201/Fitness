import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BookOpen, ChevronRight } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { CardioPlanCard } from "@/components/training/CardioPlanCard";
import { GenerateScheduleForm } from "@/components/training/GenerateScheduleForm";
import { WeekList } from "@/components/training/WeekList";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { getLatestPlan } from "@/lib/plans/queries";
import { sessionMinutes, SPLIT_LABELS, toWeekDays, type SplitId } from "@/lib/training";
import { getProgramForPlan } from "@/lib/training/queries";
import { OpenWorkoutBanner } from "@/components/workout/OpenWorkoutBanner";
import { getOpenWorkout, getRecentWorkouts } from "@/lib/workouts/queries";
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

  const [loaded, open, recent] = await Promise.all([
    getProgramForPlan(supabase, plan.id),
    getOpenWorkout(supabase),
    getRecentWorkouts(supabase, 8),
  ]);
  if (!loaded) return <GenerateScheduleForm planId={plan.id} />;

  const week = toWeekDays(
    loaded.sessions.map((s) => ({ ...s, exerciseCount: s.exercises.length, minutes: sessionMinutes(s.exercises) })),
    loaded.program.cardio_plan,
  );

  return (
    <>
      {open && <OpenWorkoutBanner workout={open} />}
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

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">History</h2>
        {recent.length ? (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {recent.map((w) => (
              <li key={w.id}>
                <Link href={`/workout/history/${w.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50">
                  <span className="flex-1 font-medium">{w.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {new Date(`${w.performed_on}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}
                  </span>
                  <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Finished workouts will show up here.</p>
        )}
      </section>
    </>
  );
}
