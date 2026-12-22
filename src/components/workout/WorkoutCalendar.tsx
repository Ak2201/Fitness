import Link from "next/link";
import { segmentedItem, segmentedList } from "@/components/ui/segmented";
import { DAY_SHORT } from "@/lib/training/schedule";
import { calendarWeeks } from "@/lib/workouts/calendar";
import { cn } from "@/lib/utils";
import { cardSurface } from "./StatCell";

/** One day of a workout calendar (40 px): a workout day is a soft brand disc, today is ringed. */
export function calendarDayClass({ workout, today, future }: { workout: boolean; today: boolean; future: boolean }): string {
  return cn(
    "grid aspect-square w-full max-w-10 place-items-center justify-self-center rounded-full text-[13px] tabular-nums",
    workout
      ? "bg-brand-soft font-semibold text-brand-text transition-colors duration-(--dur-fast) hover:bg-[color-mix(in_oklch,var(--brand-soft),var(--brand)_12%)]"
      : future
        ? "text-subtle"
        : "text-muted-foreground",
    today && "ring-[1.5px] ring-border-strong",
  );
}

/** The weekday letters above a calendar grid. */
export function CalendarWeekdays() {
  return (
    <div className="type-overline grid grid-cols-7 gap-1 text-center text-muted-foreground">
      {DAY_SHORT.map((d) => (
        <span key={d}>{d.slice(0, 1)}</span>
      ))}
    </div>
  );
}

/** The last 5 weeks; days with a finished workout are filled and link to it. */
export function WorkoutCalendar({ today, workouts }: { today: string; workouts: readonly { id: string; performed_on: string; name: string }[] }) {
  const byDay = new Map<string, { id: string; name: string }>();
  for (const w of workouts) if (!byDay.has(w.performed_on)) byDay.set(w.performed_on, w);
  const weeks = calendarWeeks(today, 5);
  return (
    <div className={cn(cardSurface, "p-3")}>
      <CalendarWeekdays />
      <div className="mt-1 grid grid-cols-7 gap-1">
        {weeks.flat().map((date) => {
          const w = byDay.get(date);
          const day = Number(date.slice(8));
          const cls = calendarDayClass({ workout: Boolean(w), today: date === today, future: date > today });
          return w ? (
            <Link key={date} href={`/workout/history/${w.id}`} className={cls} aria-label={`${w.name} on ${date}`}>
              {day}
            </Link>
          ) : (
            <span key={date} className={cls} aria-hidden>
              {day}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Month / Year switch above the history calendar (links, so the view is in the URL). */
export function CalendarViewToggle({ view, month, year }: { view: "month" | "year"; month: string; year: string }) {
  return (
    <nav aria-label="Calendar view" className={segmentedList}>
      <Link href={`/workout/history?month=${month}`} aria-current={view === "month" ? "page" : undefined} className={segmentedItem(view === "month")}>
        Month
      </Link>
      <Link href={`/workout/history?view=year&year=${year}`} aria-current={view === "year" ? "page" : undefined} className={segmentedItem(view === "year")}>
        Year
      </Link>
    </nav>
  );
}
