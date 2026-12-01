import Link from "next/link";
import { ArrowRight, ChevronRight, Dumbbell, Footprints } from "lucide-react";
import { CARDIO_LABELS } from "@/lib/labels";
import type { CardioSession } from "@/lib/training";
import { isoWeekdayOf, type UpcomingDay } from "@/lib/training/queue";
import { DAY_SHORT } from "@/lib/training/schedule";
import { cn } from "@/lib/utils";

const fmt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
export const shortDay = (iso: string, dayOfWeek: number) => `${DAY_SHORT[dayOfWeek - 1]} ${fmt(iso)}`;

/**
 * The next 7 days: lifting sessions from the queue (a missed session moves to the next gym day and
 * shows where it came from), cardio on its chosen days, and rest days.
 */
export function UpcomingWeek({
  days,
  sessionInfo,
  cardio,
}: {
  days: UpcomingDay[];
  sessionInfo: ReadonlyMap<string, { exerciseCount: number; minutes: number }>;
  cardio: readonly CardioSession[];
}) {
  return (
    <ol className="divide-y overflow-hidden rounded-xl border bg-card">
      {days.map((d) => {
        const dayCardio = cardio.filter((c) => c.dayOfWeek === d.dayOfWeek && (!c.afterLifting || d.session));
        const info = d.session ? sessionInfo.get(d.session.id) : undefined;
        const content = (
          <>
            <div className="w-14 shrink-0">
              <p className={cn("text-sm font-semibold", d.isToday && "text-primary")}>{d.isToday ? "Today" : DAY_SHORT[d.dayOfWeek - 1]}</p>
              <p className="text-[11px] text-muted-foreground">{fmt(d.date)}</p>
            </div>
            <div className="min-w-0 flex-1">
              {d.session ? (
                <>
                  <p className="flex flex-wrap items-center gap-1.5 font-medium">
                    <Dumbbell className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    {d.session.name}
                    {d.inProgress && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">In progress</span>}
                    {d.movedFrom && (
                      <span className="flex items-center gap-0.5 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                        moved from {DAY_SHORT[isoWeekdayOf(d.movedFrom) - 1]}
                        <ArrowRight className="size-3" aria-hidden />
                      </span>
                    )}
                  </p>
                  {info && (
                    <p className="text-sm text-muted-foreground">
                      {info.exerciseCount} exercises · ~{info.minutes} min
                    </p>
                  )}
                </>
              ) : (
                dayCardio.length === 0 && <p className="text-muted-foreground">Rest</p>
              )}
              {dayCardio.map((c, i) => (
                <p key={i} className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Footprints className="size-3.5 shrink-0" aria-hidden />
                  {CARDIO_LABELS[c.type]} {c.minutes} min{c.afterLifting ? " after lifting" : ""}
                </p>
              ))}
            </div>
            {d.session && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
          </>
        );
        const rowClass = cn("flex items-center gap-3 px-4 py-3", d.isToday && "bg-primary/5");
        return (
          <li key={d.date} aria-current={d.isToday ? "date" : undefined}>
            {d.session ? (
              <Link href={`/workout/session/${d.session.id}`} className={cn(rowClass, "transition-colors hover:bg-muted/50")}>
                {content}
              </Link>
            ) : (
              <div className={rowClass}>{content}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
