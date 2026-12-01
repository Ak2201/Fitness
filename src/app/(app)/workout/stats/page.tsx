import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, CalendarRange, ChevronRight, Flame } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { MuscleSplit } from "@/components/workout/stats/MuscleSplit";
import { WeeklyMuscleChart } from "@/components/workout/stats/WeeklyMuscleChart";
import { WeeklyTotalsChart } from "@/components/workout/stats/WeeklyTotalsChart";
import { requireUser } from "@/lib/auth/session";
import { addDays } from "@/lib/nutrition";
import { getUserToday } from "@/lib/time/server";
import { formatVolume } from "@/lib/units";
import { getUnits } from "@/lib/units/queries";
import { statsRangeSchema } from "@/lib/validation/workout";
import { weekStreak } from "@/lib/workouts/calendar";
import { formatHours, lastWeeks, muscleSplit, setsBetween, totalsFor, weeklyMuscleSets, weeklyTotals } from "@/lib/workouts/stats";
import { getStatsData } from "@/lib/workouts/statsQueries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Statistics" };
const WEEKS = 12;

export default function StatsPage({ searchParams }: PageProps<"/workout/stats">) {
  return (
    <div className="grid gap-5">
      <Link href="/workout" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Workout
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Statistics</h1>
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <StatsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function StatsContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const range = Number(statsRangeSchema.parse((await searchParams).range));
  const { supabase, userId } = await requireUser();
  const today = await getUserToday();
  const weeks = lastWeeks(today, WEEKS);
  // Enough history for the 12-week charts, the chosen range, and the streak.
  const from = [weeks[0], addDays(today, -(range - 1))].sort()[0];
  const [{ workouts, sets, lookup }, units, { data: streakRows }] = await Promise.all([
    getStatsData(supabase, { from, to: today }),
    getUnits(supabase, userId),
    supabase.from("workout_logs").select("performed_on").not("finished_at", "is", null).order("performed_on", { ascending: false }).limit(1000),
  ]);

  const rangeFrom = addDays(today, -(range - 1));
  const inRange = workouts.filter((w) => w.date >= rangeFrom && w.date <= today);
  const totals = totalsFor(inRange, sets, lookup);
  const split = muscleSplit(setsBetween(workouts, sets, rangeFrom, today), lookup);
  const perWeekMuscles = weeklyMuscleSets(weeks, workouts, sets, lookup);
  const chartMuscles = muscleSplit(setsBetween(workouts, sets, weeks[0], today), lookup).map((m) => m.muscle);
  const streak = weekStreak(today, (streakRows ?? []).map((r) => r.performed_on));

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Period" className="flex gap-1 rounded-lg bg-muted p-1">
          {[7, 30, 90].map((d) => (
            <Link
              key={d}
              href={d === 30 ? "/workout/stats" : `/workout/stats?range=${d}`}
              aria-current={range === d ? "page" : undefined}
              className={cn("rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap", range === d ? "bg-background shadow-sm" : "text-muted-foreground")}
            >
              {d} days
            </Link>
          ))}
        </nav>
        {streak > 0 && (
          <p className="flex items-center gap-1 text-sm font-medium whitespace-nowrap text-orange-600 dark:text-orange-400">
            <Flame className="size-4" aria-hidden /> {streak} {streak === 1 ? "week" : "weeks"} in a row
          </p>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Workouts", String(totals.workouts)],
          ["Time", formatHours(totals.durationSeconds)],
          ["Volume", formatVolume(totals.volumeKg, units.weight)],
          ["Sets", String(totals.sets)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border bg-card p-3">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="text-lg font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      <section className="grid gap-3 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Muscle split · last {range} days</h2>
        <MuscleSplit muscles={split} />
        <p className="text-xs text-muted-foreground">
          Working sets only (no warm-ups). A set counts 1 for the main muscle and ½ for each muscle that helps. Cardio isn&apos;t included.
        </p>
      </section>

      <section className="grid gap-3 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Sets per muscle each week</h2>
        <WeeklyMuscleChart weeks={perWeekMuscles} muscles={chartMuscles} />
      </section>

      <section className="grid gap-3 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Each week</h2>
        <WeeklyTotalsChart weeks={weeklyTotals(weeks, workouts, sets, lookup)} unit={units.weight} />
      </section>

      <Link href="/workout/stats/report" className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 font-medium hover:bg-muted/50">
        <CalendarRange className="size-5 text-primary" aria-hidden />
        <span className="flex-1">Monthly report</span>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
      </Link>
    </div>
  );
}
