"use client";

import Link from "next/link";
import { ChevronRight, Dumbbell, Footprints, HeartPulse } from "lucide-react";
import { CARDIO_LABELS } from "@/lib/labels";
import { DAY_NAMES, DAY_SHORT } from "@/lib/training/schedule";
import type { WeekDay } from "@/lib/training/week";
import { cn } from "@/lib/utils";
import { useTodayWeekday } from "./useTodayWeekday";

/** Mon–Sun list of lifting sessions, cardio and rest days. Today is highlighted. */
export function WeekList({ days, linkSessions = true }: { days: WeekDay[]; linkSessions?: boolean }) {
  const today = useTodayWeekday();

  return (
    <ol className="divide-y overflow-hidden rounded-xl border bg-card">
      {days.map((d) => {
        const isToday = d.dayOfWeek === today;
        const lifting = d.session?.kind === "lifting";
        const content = (
          <>
            <div className="w-11 shrink-0">
              <p className={cn("text-sm font-semibold", isToday && "text-primary")}>{DAY_SHORT[d.dayOfWeek - 1]}</p>
              {isToday && <p className="text-[11px] font-medium text-primary">Today</p>}
            </div>
            <div className="min-w-0 flex-1">
              {d.session ? (
                <p className="flex items-center gap-1.5 font-medium">
                  {lifting ? (
                    <Dumbbell className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  ) : (
                    <HeartPulse className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  )}
                  {d.session.name}
                </p>
              ) : (
                d.cardio.length === 0 && <p className="text-muted-foreground">Rest</p>
              )}
              {lifting && d.session && (
                <p className="text-sm text-muted-foreground">
                  {d.session.exerciseCount} exercises · ~{d.session.minutes} min
                </p>
              )}
              {d.cardio.map((c, i) => (
                <p key={i} className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Footprints className="size-3.5 shrink-0" aria-hidden />
                  {CARDIO_LABELS[c.type]} {c.minutes} min{c.afterLifting ? " after lifting" : ""}
                </p>
              ))}
            </div>
            {linkSessions && lifting && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
          </>
        );
        const rowClass = cn("flex items-center gap-3 px-4 py-3", isToday && "bg-primary/5");
        return (
          <li key={d.dayOfWeek} aria-current={isToday ? "date" : undefined} aria-label={DAY_NAMES[d.dayOfWeek - 1]}>
            {linkSessions && lifting && d.session ? (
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
