"use client";

import Link from "next/link";
import { ChevronRight, Hourglass } from "lucide-react";
import { useNow } from "@/components/fasting/useNow";
import { IconTile } from "@/components/ui/icon-tile";
import { ListRow } from "@/components/ui/list";
import { ProgressBar } from "@/components/ui/progress";
import { fastStatus, formatClock, formatHours, goalLabel, phaseFor, type Fast } from "@/lib/fasting/fasting";
import { cn } from "@/lib/utils";
import { rowSurface } from "./surfaces";

/**
 * Fasting row of the Food tools list (renders its own `<li>`): live time, progress and stage for a running fast;
 * otherwise a "Start a fast" link.
 */
export function FastingCardView({ running }: { running: (Fast & { id: string }) | null }) {
  const now = useNow();

  if (!running) {
    return <ListRow href="/food/fasting" icon={<Hourglass />} title="Start a fast" subtitle="Track 14:10, 16:8 and more" />;
  }

  const status = now === null ? null : fastStatus(running, new Date(now));
  const done = status?.reachedGoal ?? false;
  return (
    <li>
      <Link href="/food/fasting" aria-labelledby="fast-card-h" className={cn(rowSurface, "flex-wrap")}>
        <IconTile tone={done ? "success" : "brand"}>
          <Hourglass />
        </IconTile>
        <span className="min-w-0 flex-1">
          <span id="fast-card-h" className="block truncate text-[15px] leading-5 font-medium">
            {done ? "Fasting goal reached" : "Fasting"} · {goalLabel(running.goalHours)}
          </span>
          <span className="block truncate text-[13px] leading-[18px] text-muted-foreground tabular-nums">
            {status === null
              ? "Loading…"
              : `${phaseFor(status.elapsedMs / 3_600_000).label} · ${done ? `+${formatHours(status.overMs)}` : `${formatHours(status.remainingMs)} to go`}`}
          </span>
        </span>
        <span role="timer" aria-label="Time fasted" className="shrink-0 text-sm font-semibold tabular-nums">
          {status ? formatClock(status.elapsedMs) : "--:--:--"}
        </span>
        <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden />
        <ProgressBar decorative size="sm" value={status?.ringProgress ?? 0} tone={done ? "success" : "brand"} className="w-full" />
      </Link>
    </li>
  );
}
