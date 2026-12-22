"use client";

import Link from "next/link";
import { ChevronRight, Hourglass } from "lucide-react";
import { useNow } from "@/components/fasting/useNow";
import { fastStatus, formatClock, formatHours, goalLabel, phaseFor, type Fast } from "@/lib/fasting/fasting";
import { cn } from "@/lib/utils";

/** Compact fasting card: live time, progress and stage for a running fast; otherwise a "Start a fast" link. */
export function FastingCardView({ running }: { running: (Fast & { id: string }) | null }) {
  const now = useNow();

  if (!running) {
    return (
      <Link href="/food/fasting" className="flex items-center gap-3 rounded-3xl border bg-card p-4 hover:bg-muted">
        <span className="grid size-10 place-items-center rounded-full bg-brand/10 text-brand-text" aria-hidden>
          <Hourglass className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Start a fast</span>
          <span className="block text-sm text-muted-foreground">Track 14:10, 16:8 and more</span>
        </span>
        <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
      </Link>
    );
  }

  const status = now === null ? null : fastStatus(running, new Date(now));
  const done = status?.reachedGoal ?? false;
  return (
    <Link href="/food/fasting" aria-labelledby="fast-card-h" className="grid gap-3 rounded-3xl border bg-card p-4 hover:bg-muted">
      <span className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-full bg-brand/10 text-brand-text" aria-hidden>
          <Hourglass className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span id="fast-card-h" className="block font-semibold">
            {done ? "Fasting goal reached" : "Fasting"} · {goalLabel(running.goalHours)}
          </span>
          <span className="block text-sm text-muted-foreground tabular-nums">
            {status === null
              ? "Loading…"
              : `${phaseFor(status.elapsedMs / 3_600_000).label} · ${done ? `+${formatHours(status.overMs)}` : `${formatHours(status.remainingMs)} to go`}`}
          </span>
        </span>
        <span role="timer" aria-label="Time fasted" className="text-lg font-semibold tabular-nums">
          {status ? formatClock(status.elapsedMs) : "--:--:--"}
        </span>
      </span>
      <span className="block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <span className={cn("block h-full rounded-full transition-[width] duration-500", done ? "bg-emerald-500" : "bg-brand")} style={{ width: `${(status?.ringProgress ?? 0) * 100}%` }} />
      </span>
    </Link>
  );
}
