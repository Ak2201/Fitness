import Link from "next/link";
import { ChevronRight, MapPin } from "lucide-react";
import { ListGroup } from "@/components/ui/list";
import { activityDayLabel } from "@/lib/activity/format";
import { formatVolume, type Units } from "@/lib/units";
import type { HistoryItem } from "@/lib/workouts/queries";
import { formatElapsed } from "@/lib/workouts/viewModel";

// Fixed words, not locale formatting: this renders on the server and in the browser and must match (hydration).
const fmtDay = activityDayLabel;

/**
 * Finished workouts as list rows: name, date, time, volume, sets, place and the exercises done. `dayLabel` must be a
 * fixed formatter (no locale formatting); lists spanning years pass one that adds the year.
 */
export function HistoryList({ items, units, dayLabel = fmtDay }: { items: readonly HistoryItem[]; units: Units; dayLabel?: (isoDate: string) => string }) {
  return (
    <ListGroup>
      {items.map((w) => (
        <li key={w.id}>
          <Link
            href={`/workout/history/${w.id}`}
            className="flex min-h-14 items-center gap-3 px-4 py-3 transition-colors duration-(--dur-fast) hover:bg-surface-2 focus-visible:outline-offset-[-2px] active:bg-surface-3"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] leading-5 font-medium">{w.name}</span>
              <span className="flex flex-wrap gap-x-1.5 text-[13px] leading-[18px] text-muted-foreground tabular-nums">
                <span>{dayLabel(w.performedOn)}</span>
                {w.durationSeconds !== null && (
                  <>
                    <span aria-hidden>·</span>
                    <span>{formatElapsed(w.durationSeconds)}</span>
                  </>
                )}
                <span aria-hidden>·</span>
                <span>{formatVolume(w.volumeKg, units.weight)}</span>
                <span aria-hidden>·</span>
                <span>
                  {w.setsDone} {w.setsDone === 1 ? "set" : "sets"}
                </span>
              </span>
              {w.place && (
                <span className="flex min-w-0 items-center gap-1 text-[13px] leading-[18px] text-muted-foreground">
                  <MapPin className="size-3.5 shrink-0" aria-hidden />
                  <span className="sr-only">Where: </span>
                  <span className="truncate">{w.place}</span>
                </span>
              )}
              {w.exercises.length > 0 && (
                <span className="block truncate text-[13px] leading-[18px] text-muted-foreground">
                  {w.exercises.slice(0, 4).join(", ")}
                  {w.exercises.length > 4 && ` +${w.exercises.length - 4} more`}
                </span>
              )}
            </span>
            <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden />
          </Link>
        </li>
      ))}
    </ListGroup>
  );
}
