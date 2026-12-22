import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarRange, Flame, PartyPopper } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Badge } from "@/components/ui/badge";
import { ListGroup, ListRow } from "@/components/ui/list";
import { segmentedItem, segmentedList } from "@/components/ui/segmented";
import { StatGrid } from "@/components/ui/stat";
import { cardSurface, StatCell } from "@/components/workout/StatCell";
import { MostTrained } from "@/components/workout/stats/MostTrained";
import { MuscleBodyMap } from "@/components/workout/stats/MuscleBodyMap";
import { MuscleSplit } from "@/components/workout/stats/MuscleSplit";
import { WeeklyMuscleChart } from "@/components/workout/stats/WeeklyMuscleChart";
import { WeeklyTotalsChart } from "@/components/workout/stats/WeeklyTotalsChart";
import { requireUser } from "@/lib/auth/session";
import { getUserToday } from "@/lib/time/server";
import { formatVolume } from "@/lib/units";
import { getUnits } from "@/lib/units/queries";
import { statsRangeSchema } from "@/lib/validation/workout";
import { weekStreak } from "@/lib/workouts/calendar";
import {
  formatHours,
  lastWeeks,
  muscleSplit,
  rangeLabel,
  rangeStart,
  setsBetween,
  topExercises,
  totalsFor,
  weeklyMuscleSets,
  weeklyTotals,
  type StatsRange,
} from "@/lib/workouts/stats";
import { getStatsData } from "@/lib/workouts/statsQueries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Statistics" };
const WEEKS = 12;
const RANGE_LINKS: { range: StatsRange; label: string }[] = [
  { range: "7", label: "7 days" },
  { range: "30", label: "30 days" },
  { range: "90", label: "90 days" },
  { range: "365", label: "1 year" },
  { range: "all", label: "All time" },
];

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
  const range = statsRangeSchema.parse((await searchParams).range);
  const { supabase, userId } = await requireUser();
  const today = await getUserToday();
  const weeks = lastWeeks(today, WEEKS);
  // Enough history for the 12-week charts, the chosen range (all of it for "All time"), and the streak.
  const rangeFrom = rangeStart(range, today);
  const from = rangeFrom === undefined ? undefined : [weeks[0], rangeFrom].sort()[0];
  const [{ workouts, sets, lookup }, units, { data: streakRows }] = await Promise.all([
    getStatsData(supabase, { from, to: today }),
    getUnits(supabase, userId),
    supabase.from("workout_logs").select("performed_on").not("finished_at", "is", null).order("performed_on", { ascending: false }).limit(1000),
  ]);

  const startDay = rangeFrom ?? "0000-01-01";
  const inRange = workouts.filter((w) => w.date >= startDay && w.date <= today);
  const totals = totalsFor(inRange, sets, lookup);
  const split = muscleSplit(setsBetween(workouts, sets, startDay, today), lookup);
  const period = rangeLabel(range);
  const perWeekMuscles = weeklyMuscleSets(weeks, workouts, sets, lookup);
  const chartMuscles = muscleSplit(setsBetween(workouts, sets, weeks[0], today), lookup).map((m) => m.muscle);
  const streak = weekStreak(today, (streakRows ?? []).map((r) => r.performed_on));

  const card = cn(cardSurface, "grid gap-4 p-4");

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <nav aria-label="Period" className={cn(segmentedList, "w-full sm:w-auto")}>
          {RANGE_LINKS.map((r) => (
            <Link
              key={r.range}
              href={r.range === "30" ? "/workout/stats" : `/workout/stats?range=${r.range}`}
              aria-current={range === r.range ? "page" : undefined}
              className={cn(segmentedItem(range === r.range), "px-1")}
            >
              <span className="truncate">{r.label}</span>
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
        <h2 className="text-base font-semibold">Muscle split · {period}</h2>
        <MuscleBodyMap muscles={split} />
        <MuscleSplit muscles={split} />
        <p className="text-[13px] leading-[18px] text-muted-foreground">
          Working sets only (no warm-ups). A set counts 1 for the main muscle and ½ for each muscle that helps. Cardio isn&apos;t included.
        </p>
      </section>

      <section className={card} aria-labelledby="most-trained-title">
        <h2 id="most-trained-title" className="text-base font-semibold">
          Most trained · {period}
        </h2>
        <MostTrained bySets={topExercises(inRange, sets, lookup, 5)} byVolume={topExercises(inRange, sets, lookup, 5, "volume")} unit={units.weight} />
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
        <ListRow href="/workout/stats/year" icon={<PartyPopper />} iconTone="brand" title="Year in review" />
      </ListGroup>
    </>
  );
}
