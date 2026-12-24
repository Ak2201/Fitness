import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BarChart3, BookOpen, CalendarDays, ChevronRight, Dumbbell, Flame, Plus, TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionHeader, sectionActionLink } from "@/components/layout/SectionHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { CardioPlanCard } from "@/components/training/CardioPlanCard";
import { GenerateScheduleForm } from "@/components/training/GenerateScheduleForm";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-tile";
import { RecoveryMapSection } from "@/components/workout/RecoveryMapSection";
import { RoutineLibrary, type PlanSessionItem } from "@/components/workout/routines/RoutineLibrary";
import { QuickWorkoutSheet } from "@/components/workout/QuickWorkoutSheet";
import { StartWorkoutForm } from "@/components/workout/StartWorkoutForm";
import { shortDay, UpcomingWeek } from "@/components/workout/UpcomingWeek";
import { WorkoutCalendar } from "@/components/workout/WorkoutCalendar";
import { requireUser } from "@/lib/auth/session";
import { addDays } from "@/lib/nutrition";
import { getLatestPlan } from "@/lib/plans/queries";
import { getUserToday } from "@/lib/time/server";
import { sessionMinutes, SPLIT_LABELS, type SplitId } from "@/lib/training";
import { getProgramForPlan } from "@/lib/training/queries";
import { EquipmentPlanNoteForUser } from "@/components/training/EquipmentPlanNoteForUser";
import { weekStreak } from "@/lib/workouts/calendar";
import { getExerciseInfo, getOpenWorkout, getRecentWorkouts, getWorkoutsBetween } from "@/lib/workouts/queries";
import { getUnits } from "@/lib/units/queries";
import { HistoryList } from "@/components/workout/HistoryList";
import { getRoutineLibrary } from "@/lib/workouts/routineQueries";
import { PLACE_LABELS } from "@/lib/training/equipment";
import { finisherTypesFor } from "@/lib/workouts/quick.server";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries";
import { getUpcoming } from "@/lib/workouts/upcoming";
import { startEmptyWorkout } from "./actions";

export const metadata: Metadata = { title: "Workout" };

const HERO = "grid gap-4 rounded-3xl border border-border/70 bg-card p-5 shadow-raised";
/** Small header links: 36 px tall with the touch area stretched to 44 px. */
const HEADER_LINK = "relative px-2.5 after:absolute after:inset-x-0 after:-inset-y-1";

export default function WorkoutPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        title="Workout"
        actions={
          <>
            <Link href="/workout/stats" className={buttonVariants({ variant: "secondary", size: "sm", className: HEADER_LINK })}>
              <BarChart3 aria-hidden /> Statistics
            </Link>
            <Link href="/workout/exercises" className={buttonVariants({ variant: "secondary", size: "sm", className: HEADER_LINK })}>
              <BookOpen aria-hidden /> Exercises
            </Link>
          </>
        }
      />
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
        <Streak weeks={streak} />
        <Link
          href="/onboarding"
          className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card px-4 py-3 text-[15px] leading-5 font-medium shadow-card transition-colors duration-(--dur-fast) hover:bg-surface-2"
        >
          <span className="min-w-0">Set up your plan to get a workout schedule</span> <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden />
        </Link>
        {open ? <StartWorkoutForm sessionId="" openWorkout={{ id: open.id, name: open.name }} /> : <QuickStart />}
        <RecoveryMapSection />
        <Routines open={open} sessions={[]} />
        <RecentHistory today={today} recent={recent} />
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
      <Streak weeks={streak} />
      {open ? (
        <section className={HERO}>
          <div className="grid min-w-0 gap-1">
            <p className="type-overline text-brand-text">In progress</p>
            <p className="type-title">{open.name}</p>
          </div>
          <StartWorkoutForm sessionId={open.session_id ?? ""} openWorkout={{ id: open.id, name: open.name }} />
        </section>
      ) : (
        <QuickStart />
      )}

      {!open && next?.session && (
        <section className={HERO} aria-labelledby="up-next">
          <div className="grid min-w-0 gap-1">
            <p className="type-overline text-muted-foreground">{next.isToday ? "Today" : `Up next · ${shortDay(next.date, next.dayOfWeek)}`}</p>
            <p id="up-next" className="type-title">
              {next.session.name}
            </p>
            <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">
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

      {/* Phase 19: plan exercises that need equipment you don't have */}
      <EquipmentPlanNoteForUser slugs={loaded.sessions.flatMap((x) => x.exercises.map((e) => e.exercise_slug))} />

      <RecoveryMapSection />

      <Routines open={open} sessions={loaded.sessions.filter((x) => x.kind === "lifting" && x.exercises.length > 0)} />

      {upcoming.behind > 0 && (
        <p className="flex items-start gap-2.5 rounded-xl bg-warning-soft p-3.5 text-sm">
          <TriangleAlert className="mt-px size-[18px] shrink-0 text-warning-text" aria-hidden />
          <span className="min-w-0">
            {upcoming.behind} {upcoming.behind === 1 ? "session was" : "sessions were"} missed, so your next sessions moved forward. Nothing is skipped. Your goal date
            takes this into account.
          </span>
        </p>
      )}

      <ScheduleAndHistory>
        <section className="grid gap-3">
          <SectionHeader
            title="Next 7 days"
            action={
              <Link href="/more/schedule" className={sectionActionLink}>
                <CalendarDays className="size-4" aria-hidden /> Change days
              </Link>
            }
          />
          <UpcomingWeek days={upcoming.days} sessionInfo={sessionInfo} cardio={loaded.program.cardio_plan.sessions} />
          <p className="text-[13px] leading-[18px] text-muted-foreground">
            {SPLIT_LABELS[loaded.program.split as SplitId] ?? loaded.program.split}. Every {loaded.program.deload_every_weeks}th week is a lighter deload week.
          </p>
        </section>

        <section className="grid gap-3">
          <SectionHeader title="Cardio" />
          <CardioPlanCard plan={loaded.program.cardio_plan} />
        </section>

        <RecentHistory today={today} recent={recent} />
      </ScheduleAndHistory>
    </>
  );
}

/** The last five weeks as a calendar, the latest workouts with their totals, and a link to all of them. */
async function RecentHistory({ today, recent }: { today: string; recent: { id: string; name: string; performed_on: string }[] }) {
  const { supabase, userId } = await requireUser();
  const [items, units] = await Promise.all([getWorkoutsBetween(supabase, addDays(today, -35), today), getUnits(supabase, userId)]);
  return (
    <section className="grid gap-3">
      <SectionHeader
        title="History"
        action={
          recent.length > 0 ? (
            <Link href="/workout/history" className={sectionActionLink}>
              See all
            </Link>
          ) : undefined
        }
      />
      <WorkoutCalendar today={today} workouts={recent.filter((w) => w.performed_on >= addDays(today, -35))} />
      {items.length ? <HistoryList items={items.slice(0, 5)} units={units} /> : <EmptyState icon={Dumbbell}>Finished workouts will show up here.</EmptyState>}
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

/**
 * "Start from scratch", plus a quick workout built for the time you have (Phase 19; not part of the plan queue).
 * Only shown while no workout is open.
 */
async function QuickStart() {
  const { supabase, userId } = await requireUser();
  const [settings, finisherTypes] = await Promise.all([getWorkoutSettings(supabase, userId), finisherTypesFor(supabase, userId)]);
  const place = settings.equipment.place;
  return (
    <section className="grid gap-3" aria-labelledby="quick-start">
      <SectionHeader id="quick-start" title="Quick start" />
      <form action={startEmptyWorkout}>
        <Button type="submit" variant="secondary" size="lg" className="w-full justify-start gap-3 px-4">
          <Plus className="text-brand-text" aria-hidden /> Start an empty workout
        </Button>
      </form>
      <QuickWorkoutSheet placeLabel={place === "bodyweight" ? "My equipment" : PLACE_LABELS[place]} finisherTypes={finisherTypes} />
    </section>
  );
}

/** The week ahead, cardio and history, folded under the routines so starting a workout comes first. */
function ScheduleAndHistory({ children }: { children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-2xl border border-border/70 bg-card px-4 py-3 shadow-card transition-colors duration-(--dur-fast) hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
        <IconTile tone="brand">
          <CalendarDays />
        </IconTile>
        <span className="min-w-0 flex-1 truncate text-[15px] leading-5 font-medium">Schedule &amp; history</span>
        <ChevronRight className="size-4 shrink-0 text-subtle transition-transform duration-(--dur-base) group-open:rotate-90" aria-hidden />
      </summary>
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6">{children}</div>
    </details>
  );
}

/** "N weeks in a row", shown under the title while the streak is alive. */
function Streak({ weeks }: { weeks: number }) {
  if (weeks <= 0) return null;
  return (
    <Badge variant="brand" className="-mt-4 h-6 gap-1 px-2 text-xs">
      <Flame aria-hidden /> {weeks} {weeks === 1 ? "week" : "weeks"} in a row
    </Badge>
  );
}
