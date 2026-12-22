import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight, Dumbbell, Flame } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { HistoryPlaceFilter } from "@/components/workout/HistoryPlaceFilter";
import { cardSurface } from "@/components/workout/StatCell";
import { calendarDayClass, CalendarViewToggle, CalendarWeekdays } from "@/components/workout/WorkoutCalendar";
import { HistoryYearCard } from "@/components/workout/stats/HistoryYearCard";
import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { getUserToday } from "@/lib/time/server";
import { formatVolume } from "@/lib/units";
import { getUnits } from "@/lib/units/queries";
import { monthSchema, yearSchema } from "@/lib/validation/workout";
import { monthGrid, weekStreak } from "@/lib/workouts/calendar";
import { getRecentWorkouts, getWorkoutPlaces, getWorkoutsBetween } from "@/lib/workouts/queries";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries";
import { monthRange, shiftMonth, yearCalendar } from "@/lib/workouts/stats";
import { getYearCalendarData } from "@/lib/workouts/statsQueries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Workout history" };

// Fixed words, not locale formatting (server and browser must render the same text).
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthName = (m: string) => `${MONTH_NAMES[Number(m.slice(5, 7)) - 1] ?? ""} ${m.slice(0, 4)}`;

export default function HistoryIndexPage({ searchParams }: PageProps<"/workout/history">) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <Suspense fallback={<PageSkeleton variant="list" />}>
        <HistoryIndex searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function HistoryIndex({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { supabase, userId } = await requireUser();
  const today = await getUserToday();
  const thisMonth = today.slice(0, 7);
  const parsed = monthSchema.safeParse(sp.month);
  const month = parsed.success && parsed.data <= thisMonth ? parsed.data : thisMonth;
  const { from, to } = monthRange(month);
  // Year view (?view=year&year=2026): a 12-month heat map instead of the month calendar and list.
  const yearParsed = yearSchema.safeParse(sp.year);
  const year = sp.view === "year" ? (yearParsed.success && yearParsed.data <= today.slice(0, 4) ? yearParsed.data : today.slice(0, 4)) : null;
  const [items, units, recent, yearData, settings, places] = await Promise.all([
    year ? Promise.resolve([]) : getWorkoutsBetween(supabase, from, to),
    getUnits(supabase, userId),
    getRecentWorkouts(supabase, 120),
    year ? getYearCalendarData(supabase, year) : null,
    year ? getWorkoutSettings(supabase, userId) : null,
    // Places for the "Where" filter come from all history; without them the month list still works.
    year
      ? Promise.resolve([])
      : getWorkoutPlaces(supabase).catch((e: unknown) => {
          logFailure("workout", "historyPlaces", e);
          return [] as string[];
        }),
  ]);
  const streak = weekStreak(today, recent.map((w) => w.performed_on));
  const byDay = new Map<string, number>();
  for (const w of items) byDay.set(w.performedOn, (byDay.get(w.performedOn) ?? 0) + 1);
  const firstOn = new Map<string, string>();
  for (const w of [...items].reverse()) if (!firstOn.has(w.performedOn)) firstOn.set(w.performedOn, w.id);
  const prev = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  const volume = items.reduce((t, w) => t + w.volumeKg, 0);

  const monthNav = cn(buttonVariants({ variant: "ghost", size: "icon" }), "rounded-full text-muted-foreground");

  return (
    <>
      <PageHeader
        title="History"
        back={{ href: "/workout", label: "Workout" }}
        actions={
          streak > 0 && (
            <Badge variant="brand" className="mb-1.5">
              <Flame aria-hidden /> {streak} {streak === 1 ? "week" : "weeks"} in a row
            </Badge>
          )
        }
      />

      <CalendarViewToggle view={year ? "year" : "month"} month={month} year={year ?? month.slice(0, 4)} />
      {year && yearData && settings ? (
        <HistoryYearCard
          year={year}
          months={yearCalendar(year, yearData.dates, settings.firstDayOfWeek)}
          today={today}
          first={settings.firstDayOfWeek}
          hasPrev={yearData.firstYear !== null && String(Number(year) - 1) >= yearData.firstYear}
        />
      ) : (
      <>
      <section className={cn(cardSurface, "p-3")} aria-label={`Calendar for ${monthName(month)}`}>
        <div className="mb-2 flex items-center justify-between">
          <Link href={`/workout/history?month=${prev}`} className={monthNav} aria-label={`Previous month, ${monthName(prev)}`}>
            <ChevronLeft className="size-5" aria-hidden />
          </Link>
          <h2 className="text-base font-semibold">{monthName(month)}</h2>
          {next <= thisMonth ? (
            <Link href={`/workout/history?month=${next}`} className={monthNav} aria-label={`Next month, ${monthName(next)}`}>
              <ChevronRight className="size-5" aria-hidden />
            </Link>
          ) : (
            <span className="size-11" aria-hidden />
          )}
        </div>
        <CalendarWeekdays />
        <div className="mt-1 grid grid-cols-7 gap-1">
          {monthGrid(month)
            .flat()
            .map((date, i) => {
              if (!date) return <span key={`x${i}`} aria-hidden />;
              const count = byDay.get(date) ?? 0;
              const cls = calendarDayClass({ workout: count > 0, today: date === today, future: date > today });
              return count ? (
                <Link key={date} href={`/workout/history/${firstOn.get(date)}`} className={cls} aria-label={`${count} ${count === 1 ? "workout" : "workouts"} on ${date}`}>
                  {Number(date.slice(8))}
                </Link>
              ) : (
                <span key={date} className={cls} aria-hidden>
                  {Number(date.slice(8))}
                </span>
              );
            })}
        </div>
        <p className="mt-3 text-center text-[13px] leading-[18px] text-muted-foreground tabular-nums">
          {items.length} {items.length === 1 ? "workout" : "workouts"} · {formatVolume(volume, units.weight)}
        </p>
      </section>

      <HistoryPlaceFilter key={month} items={items} places={places} units={units} empty={<EmptyState icon={Dumbbell}>No finished workouts in {monthName(month)}.</EmptyState>} />
      </>
      )}
    </>
  );
}
