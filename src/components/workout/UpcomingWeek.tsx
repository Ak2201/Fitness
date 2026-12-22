import Link from "next/link";
import { ArrowRight, ChevronRight, Dumbbell, Footprints } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
    <ol className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card">
      {days.map((d) => {
        const dayCardio = cardio.filter((c) => c.dayOfWeek === d.dayOfWeek && (!c.afterLifting || d.session));
        const info = d.session ? sessionInfo.get(d.session.id) : undefined;
        const content = (
          <>
            <div className="w-14 shrink-0">
              <p className={cn("text-sm font-semibold", d.isToday && "text-brand-text")}>{d.isToday ? "Today" : DAY_SHORT[d.dayOfWeek - 1]}</p>
              <p className="text-[11px] leading-4 text-muted-foreground tabular-nums">{fmt(d.date)}</p>
            </div>
            <div className="min-w-0 flex-1">
              {d.session ? (
                <>
                  <p className="flex flex-wrap items-center gap-1.5 text-[15px] leading-5 font-medium">
                    <Dumbbell className="size-4 shrink-0 text-brand-text" aria-hidden />
                    {d.session.name}
                    {d.inProgress && <Badge variant="success">In progress</Badge>}
                    {d.movedFrom && (
                      <Badge variant="warning">
                        moved from {DAY_SHORT[isoWeekdayOf(d.movedFrom) - 1]}
                        <ArrowRight aria-hidden />
                      </Badge>
                    )}
                  </p>
                  {info && (
                    <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">
                      {info.exerciseCount} exercises · ~{info.minutes} min
                    </p>
                  )}
                </>
              ) : (
                dayCardio.length === 0 && <p className="text-sm text-muted-foreground">Rest</p>
              )}
              {dayCardio.map((c, i) => (
                <p key={i} className="flex items-center gap-1.5 text-[13px] leading-[18px] text-muted-foreground">
                  <Footprints className="size-3.5 shrink-0 text-info-text" aria-hidden />
                  {CARDIO_LABELS[c.type]} {c.minutes} min{c.afterLifting ? " after lifting" : ""}
                </p>
              ))}
            </div>
            {d.session && <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden />}
          </>
        );
        const rowClass = cn("flex min-h-14 items-center gap-3 px-4 py-3", d.isToday && "bg-brand-soft");
        return (
          <li key={d.date} aria-current={d.isToday ? "date" : undefined}>
            {d.session ? (
              <Link href={`/workout/session/${d.session.id}`} className={cn(rowClass, "transition-colors duration-(--dur-fast) focus-visible:outline-offset-[-2px]", !d.isToday && "hover:bg-surface-2")}>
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
