import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BarChart3, BookOpen, CalendarDays, ChevronRight, Flame, Plus, TriangleAlert } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { CardioPlanCard } from "@/components/training/CardioPlanCard";
import { GenerateScheduleForm } from "@/components/training/GenerateScheduleForm";
import { Button, buttonVariants } from "@/components/ui/button";
import { RecoveryMapSection } from "@/components/workout/RecoveryMapSection";
import { RoutineLibrary, type PlanSessionItem } from "@/components/workout/routines/RoutineLibrary";
import { StartWorkoutForm } from "@/components/workout/StartWorkoutForm";
import { shortDay, UpcomingWeek } from "@/components/workout/UpcomingWeek";
import { WorkoutCalendar } from "@/components/workout/WorkoutCalendar";
import { requireUser } from "@/lib/auth/session";
import { addDays } from "@/lib/nutrition";
import { getLatestPlan } from "@/lib/plans/queries";
import { getUserToday } from "@/lib/time/server";
import { sessionMinutes, SPLIT_LABELS, type SplitId } from "@/lib/training";
import { getProgramForPlan } from "@/lib/training/queries";
import { weekStreak } from "@/lib/workouts/calendar";
import { getExerciseInfo, getOpenWorkout, getRecentWorkouts, getWorkoutsBetween } from "@/lib/workouts/queries";
import { getUnits } from "@/lib/units/queries";
import { HistoryList } from "@/components/workout/HistoryList";
import { getRoutineLibrary } from "@/lib/workouts/routineQueries";
import { getUpcoming } from "@/lib/workouts/upcoming";
import { cn } from "@/lib/utils";
import { startEmptyWorkout } from "./actions";

export const metadata: Metadata = { title: "Workout" };

export default function WorkoutPage() {
  return (
    <div className="grid gap-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Workout</h1>
        <div className="flex gap-1">
          <Link href="/workout/stats" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "h-9 text-muted-foreground")}>
            <BarChart3 aria-hidden /> Statistics
          </Link>
          <Link href="/workout/exercises" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "h-9 text-muted-foreground")}>
            <BookOpen aria-hidden /> Exercises
          </Link>
        </div>
      </div>
      <Suspense fallback={<PageSkeleton hero={false} cards={4} />}>
        <WorkoutContent />
      </Suspense>
    </div>
  );
}

async function WorkoutContent() {
  const { supabase, userId } = await requireUser();
  const [plan, today] = await Promise.all([getLatestPlan(supabase, userId), getUserToday()]);
  if (!plan) {
    const [open, recent] = await Promise.all([getOpenWorkout(supabase), getRecentWorkouts(supabase, 60)]);
    const streak = weekStreak(today, recent.map((w) => w.performed_on));
    return (
      <>
        {streak > 0 && (
          <p className="flex items-center gap-1 text-sm font-medium text-orange-600 dark:text-orange-400">
            <Flame className="size-4" aria-hidden /> {streak} {streak === 1 ? "week" : "weeks"} in a row
          </p>
        )}
        <Link href="/onboarding" className="flex items-center justify-between rounded-xl border bg-card px-4 py-4 font-medium">
          Set up your plan to get a workout schedule <ChevronRight className="size-4" aria-hidden />
        </Link>
        {open ? <StartWorkoutForm sessionId="" openWorkout={{ id: open.id, name: open.name }} /> : <QuickStart />}
        <RecoveryMapSection />
        <Routines open={open} sessions={[]} />
        <RecentHistory today={today} recent={recent} streak={0} />
      </>
    );
  }

  const [loaded, open, recent] = await Promise.all([getProgramForPlan(supabase, plan.id), getOpenWorkout(supabase), getRecentWorkouts(supabase, 40)]);
  if (!loaded) return <GenerateScheduleForm planId={plan.id} />;

  const upcoming = await getUpcoming(supabase, loaded, today, 7);
  const sessionInfo = new Map(
    loaded.sessions.map((s) => [
      s.id,
      {
        exerciseCount: s.exercises.length,
        minutes: sessionMinutes(s.exercises),
      },
    ]),
  );
  const next = upcoming.days.find((d) => d.session);
  const streak = weekStreak(today, recent.map((w) => w.performed_on));

  return (
    <>
      {open ? (
        <section className="grid gap-2 rounded-2xl border border-brand/40 bg-brand/5 p-4">
          <p className="text-sm font-medium text-brand-text">In progress</p>
          <p className="text-xl font-semibold">{open.name}</p>
          <StartWorkoutForm sessionId={open.session_id ?? ""} openWorkout={{ id: open.id, name: open.name }} />
        </section>
      ) : (
        <QuickStart />
      )}

      {!open && next?.session && (
        <section className="grid gap-3 rounded-2xl border bg-card p-4" aria-labelledby="up-next">
          <div>
            <p className="text-sm text-muted-foreground">{next.isToday ? "Today" : `Up next · ${shortDay(next.date, next.dayOfWeek)}`}</p>
            <p id="up-next" className="text-xl font-semibold">
              {next.session.name}
            </p>
            <p className="text-sm text-muted-foreground">
              {sessionInfo.get(next.session.id)?.exerciseCount} exercises · ~{sessionInfo.get(next.session.id)?.minutes} min · every set has a target
            </p>
          </div>
          {next.isToday ? (
            <StartWorkoutForm sessionId={next.session.id} openWorkout={null} />
          ) : (
            <StartWorkoutForm sessionId={next.session.id} openWorkout={null} label="Train today instead" variant="outline" />
          )}
        </section>
      )}

      <RecoveryMapSection />

      <Routines open={open} sessions={loaded.sessions.filter((x) => x.kind === "lifting" && x.exercises.length > 0)} />

      {upcoming.behind > 0 && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/5 px-3 py-2.5 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
          <span>
            {upcoming.behind} {upcoming.behind === 1 ? "session was" : "sessions were"} missed, so your next sessions moved forward. Nothing is skipped. Your goal date
            takes this into account.
          </span>
        </p>
      )}

      <ScheduleAndHistory>
        <section className="grid gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">Next 7 days</h2>
            <Link href="/more/schedule" className="flex items-center gap-1 text-sm text-primary hover:underline">
              <CalendarDays className="size-4" aria-hidden /> Change days
            </Link>
          </div>
          <UpcomingWeek days={upcoming.days} sessionInfo={sessionInfo} cardio={loaded.program.cardio_plan.sessions} />
          <p className="text-sm text-muted-foreground">
            {SPLIT_LABELS[loaded.program.split as SplitId] ?? loaded.program.split}. Every {loaded.program.deload_every_weeks}th week is a lighter deload week.
          </p>
        </section>

        <section className="grid gap-3">
          <h2 className="text-lg font-semibold">Cardio</h2>
          <CardioPlanCard plan={loaded.program.cardio_plan} />
        </section>

        <RecentHistory today={today} recent={recent} streak={streak} />
      </ScheduleAndHistory>
    </>
  );
}

/** The last five weeks as a calendar, the latest workouts with their totals, and a link to all of them. */
async function RecentHistory({ today, recent, streak }: { today: string; recent: { id: string; name: string; performed_on: string }[]; streak: number }) {
  const { supabase, userId } = await requireUser();
  const [items, units] = await Promise.all([getWorkoutsBetween(supabase, addDays(today, -35), today), getUnits(supabase, userId)]);
  return (
    <section className="grid gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">History</h2>
        <div className="flex items-center gap-3">
          {streak > 0 && (
            <p className="flex items-center gap-1 text-sm font-medium text-orange-600 dark:text-orange-400">
              <Flame className="size-4" aria-hidden /> {streak} {streak === 1 ? "week" : "weeks"} in a row
            </p>
          )}
          {recent.length > 0 && (
            <Link href="/workout/history" className="text-sm text-primary hover:underline">
              See all
            </Link>
          )}
        </div>
      </div>
      <WorkoutCalendar today={today} workouts={recent.filter((w) => w.performed_on >= addDays(today, -35))} />
      {items.length ? <HistoryList items={items.slice(0, 5)} units={units} /> : <p className="text-sm text-muted-foreground">Finished workouts will show up here.</p>}
    </section>
  );
}

/** The user's routines and folders, plus the generated plan's sessions as "My plan". */
async function Routines({
  open,
  sessions,
}: {
  open: { id: string; name: string } | null;
  sessions: {
    id: string;
    name: string;
    exercises: { exercise_slug: string; sets: number }[];
  }[];
}) {
  const { supabase } = await requireUser();
  const { folders, routines } = await getRoutineLibrary(supabase);
  const slugs = [...new Set([...routines.flatMap((r) => r.exercises.map((e) => e.slug)), ...sessions.flatMap((x) => x.exercises.map((e) => e.exercise_slug))])];
  const info = await getExerciseInfo(supabase, slugs);
  const name = (slug: string) => info(slug)?.name ?? slug;
  const planSessions: PlanSessionItem[] = sessions.map((x) => ({
    id: x.id,
    name: x.name,
    exerciseNames: x.exercises.map((e) => name(e.exercise_slug)),
    exerciseCount: x.exercises.length,
    setCount: x.exercises.reduce((t, e) => t + e.sets, 0),
  }));
  return (
    <RoutineLibrary
      folders={folders}
      routines={routines.map((r) => ({
        id: r.id,
        name: r.name,
        folderId: r.folderId,
        exerciseNames: r.exercises.map((e) => name(e.slug)),
        exerciseCount: r.exercises.length,
        setCount: r.exercises.reduce((t, e) => t + e.sets, 0),
      }))}
      planSessions={planSessions}
      openWorkout={open ? { id: open.id, name: open.name } : null}
    />
  );
}

/** One big "start from scratch" button, like a gym app's quick start. */
function QuickStart() {
  return (
    <section className="grid gap-2" aria-labelledby="quick-start">
      <h2 id="quick-start" className="text-sm font-semibold text-muted-foreground">
        Quick start
      </h2>
      <form action={startEmptyWorkout}>
        <Button type="submit" variant="secondary" className="h-12 w-full justify-start gap-3 rounded-xl px-4 text-base font-semibold">
          <Plus className="text-brand-text" aria-hidden /> Start an empty workout
        </Button>
      </form>
    </section>
  );
}

/** The week ahead, cardio and history, folded under the routines so starting a workout comes first. */
function ScheduleAndHistory({ children }: { children: React.ReactNode }) {
  return (
    <details className="group rounded-2xl border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3.5 font-semibold [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          <CalendarDays className="size-5 text-brand-text" aria-hidden /> Schedule &amp; history
        </span>
        <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
      </summary>
      <div className="grid gap-5 px-4 pb-4">{children}</div>
    </details>
  );
}
