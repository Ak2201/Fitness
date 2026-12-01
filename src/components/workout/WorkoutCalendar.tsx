import Link from "next/link";
import { DAY_SHORT } from "@/lib/training/schedule";
import { calendarWeeks } from "@/lib/workouts/calendar";
import { cn } from "@/lib/utils";

/** The last 5 weeks; days with a finished workout are filled and link to it. */
export function WorkoutCalendar({ today, workouts }: { today: string; workouts: readonly { id: string; performed_on: string; name: string }[] }) {
  const byDay = new Map<string, { id: string; name: string }>();
  for (const w of workouts) if (!byDay.has(w.performed_on)) byDay.set(w.performed_on, w);
  const weeks = calendarWeeks(today, 5);
  return (
    <div className="rounded-xl border bg-card p-3">
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
        {DAY_SHORT.map((d) => (
          <span key={d}>{d.slice(0, 1)}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {weeks.flat().map((date) => {
          const w = byDay.get(date);
          const day = Number(date.slice(8));
          const isToday = date === today;
          const future = date > today;
          const cls = cn(
            "grid aspect-square place-items-center rounded-full text-xs tabular-nums transition-transform",
            w ? "bg-primary font-semibold text-primary-foreground hover:scale-110" : future ? "text-muted-foreground/40" : "text-muted-foreground",
            isToday && !w && "ring-2 ring-primary/50",
          );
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
