import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarRange, Flame } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Badge } from "@/components/ui/badge";
import { ListGroup, ListRow } from "@/components/ui/list";
import { segmentedItem, segmentedList } from "@/components/ui/segmented";
import { StatGrid } from "@/components/ui/stat";
import { cardSurface, StatCell } from "@/components/workout/StatCell";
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
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader title="Statistics" back={{ href: "/workout", label: "Workout" }} />
      <Suspense fallback={<PageSkeleton variant="stats" />}>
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

  const card = cn(cardSurface, "grid gap-4 p-4");

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <nav aria-label="Period" className={segmentedList}>
          {[7, 30, 90].map((d) => (
            <Link
              key={d}
              href={d === 30 ? "/workout/stats" : `/workout/stats?range=${d}`}
              aria-current={range === d ? "page" : undefined}
              className={cn(segmentedItem(range === d), "whitespace-nowrap")}
            >
              {d} days
            </Link>
          ))}
        </nav>
        {streak > 0 && (
          <Badge variant="brand">
            <Flame aria-hidden /> {streak} {streak === 1 ? "week" : "weeks"} in a row
          </Badge>
        )}
      </div>

      <StatGrid cols={4}>
        <StatCell label="Workouts" value={String(totals.workouts)} />
        <StatCell label="Time" value={formatHours(totals.durationSeconds)} />
        <StatCell label="Volume" value={formatVolume(totals.volumeKg, units.weight)} />
        <StatCell label="Sets" value={String(totals.sets)} />
      </StatGrid>

      <section className={card}>
        <h2 className="text-base font-semibold">Muscle split · last {range} days</h2>
        <MuscleSplit muscles={split} />
        <p className="text-[13px] leading-[18px] text-muted-foreground">
          Working sets only (no warm-ups). A set counts 1 for the main muscle and ½ for each muscle that helps. Cardio isn&apos;t included.
        </p>
      </section>

      <section className={card}>
        <h2 className="text-base font-semibold">Sets per muscle each week</h2>
        <WeeklyMuscleChart weeks={perWeekMuscles} muscles={chartMuscles} />
      </section>

      <section className={card}>
        <h2 className="text-base font-semibold">Each week</h2>
        <WeeklyTotalsChart weeks={weeklyTotals(weeks, workouts, sets, lookup)} unit={units.weight} />
      </section>

      <ListGroup>
        <ListRow href="/workout/stats/report" icon={<CalendarRange />} iconTone="brand" title="Monthly report" />
      </ListGroup>
    </>
  );
}
