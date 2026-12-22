import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Dumbbell, Flame, Star, Trophy } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ListGroup, ListRow } from "@/components/ui/list";
import { StatGrid } from "@/components/ui/stat";
import { cardSurface, StatCell } from "@/components/workout/StatCell";
import { MuscleBodyMap } from "@/components/workout/stats/MuscleBodyMap";
import { MuscleSplit } from "@/components/workout/stats/MuscleSplit";
import { YearHeatmap } from "@/components/workout/stats/YearHeatmap";
import { YearMonthsChart } from "@/components/workout/stats/YearMonthsChart";
import { requireUser } from "@/lib/auth/session";
import { getUserToday } from "@/lib/time/server";
import { formatVolume } from "@/lib/units";
import { getUnits } from "@/lib/units/queries";
import { yearSchema } from "@/lib/validation/workout";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries";
import { formatHours, yearCalendar, yearInReview, yearRange } from "@/lib/workouts/stats";
import { getFirstWorkoutYear, getStatsData } from "@/lib/workouts/statsQueries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Year in review" };

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });

export default function YearPage({ searchParams }: PageProps<"/workout/stats/year">) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <Suspense fallback={<PageSkeleton variant="stats" />}>
        <YearContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function YearContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { supabase, userId } = await requireUser();
  const today = await getUserToday();
  const thisYear = today.slice(0, 4);
  const parsed = yearSchema.safeParse(sp.year);
  const year = parsed.success && parsed.data <= thisYear ? parsed.data : thisYear;
  // All history up to the end of the year, so records are judged against everything before.
  const [{ workouts, sets, lookup }, units, settings, firstYear] = await Promise.all([
    getStatsData(supabase, { to: yearRange(year).to }),
    getUnits(supabase, userId),
    getWorkoutSettings(supabase, userId),
    getFirstWorkoutYear(supabase),
  ]);
  const first = settings.firstDayOfWeek;
  const r = yearInReview(year, workouts, sets, lookup, first);
  const calendar = yearCalendar(
    year,
    workouts.map((w) => w.date),
    first,
  );
  const prev = String(Number(year) - 1);
  const next = String(Number(year) + 1);
  const hasPrev = firstYear !== null && prev >= firstYear;
  const nav = cn(buttonVariants({ variant: "ghost", size: "icon" }), "rounded-full text-muted-foreground");
  const card = cn(cardSurface, "grid gap-4 p-4");

  return (
    <>
      <PageHeader
        back={{ href: "/workout/stats", label: "Statistics" }}
        overline="Year in review"
        title={year}
        actions={
          <>
            {hasPrev ? (
              <Link href={`/workout/stats/year?year=${prev}`} className={nav} aria-label={`Previous year, ${prev}`}>
                <ChevronLeft className="size-5" aria-hidden />
              </Link>
            ) : (
              <span className="size-11" aria-hidden />
            )}
            {next <= thisYear ? (
              <Link href={`/workout/stats/year?year=${next}`} className={nav} aria-label={`Next year, ${next}`}>
                <ChevronRight className="size-5" aria-hidden />
              </Link>
            ) : (
              <span className="size-11" aria-hidden />
            )}
          </>
        }
      />

      {r.totals.workouts === 0 ? (
        <EmptyState icon={Dumbbell}>No finished workouts in {year}.</EmptyState>
      ) : (
        <>
          <StatGrid aria-label={`${year} totals`}>
            <StatCell label="Workouts" value={String(r.totals.workouts)} />
            <StatCell label="Time" value={formatHours(r.totals.durationSeconds)} />
            <StatCell label="Volume" value={formatVolume(r.totals.volumeKg, units.weight)} />
            <StatCell label="Sets" value={String(r.totals.sets)} />
          </StatGrid>

          <ListGroup aria-label="Highlights">
            {r.favourite && (
              <ListRow
                href={`/workout/exercises/${r.favourite.slug}`}
                icon={<Star />}
                iconTone="brand"
                title={r.favourite.name}
                subtitle={`Favourite exercise · ${r.favourite.sets} sets in ${r.favourite.workouts} ${r.favourite.workouts === 1 ? "workout" : "workouts"}`}
              />
            )}
            {r.bestMonth && (
              <ListRow
                href={`/workout/stats/report?month=${r.bestMonth.month}`}
                icon={<CalendarDays />}
                iconTone="info"
                title={monthName(r.bestMonth.month)}
                subtitle={`Best month · ${r.bestMonth.workouts} ${r.bestMonth.workouts === 1 ? "workout" : "workouts"} · ${formatVolume(r.bestMonth.volumeKg, units.weight)}`}
              />
            )}
            <ListRow
              icon={<Flame />}
              iconTone="warning"
              title="Longest streak"
              value={`${r.longestStreakWeeks} ${r.longestStreakWeeks === 1 ? "week" : "weeks"} in a row`}
            />
            <ListRow icon={<Trophy />} iconTone="success" title="Records set" value={String(r.records)} />
          </ListGroup>

          <section className={card}>
            <h2 className="text-base font-semibold">Each month</h2>
            <YearMonthsChart months={r.months} unit={units.weight} />
          </section>

          <section className={card}>
            <h2 className="text-base font-semibold">Workout days</h2>
            <YearHeatmap months={calendar} today={today} first={first} />
          </section>

          <section className={card}>
            <h2 className="text-base font-semibold">Muscle split</h2>
            <MuscleBodyMap muscles={r.muscles} />
            <MuscleSplit muscles={r.muscles} empty={`No working sets in ${year}.`} />
            <p className="text-[13px] leading-[18px] text-muted-foreground">
              Working sets only (no warm-ups); ½ set for each helping muscle. Records count each new best once per exercise per workout, judged against everything you did
              before. Streaks count weeks with at least one workout.
            </p>
          </section>
        </>
      )}
    </>
  );
}
