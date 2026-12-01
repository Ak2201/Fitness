import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { formatVolume, type Units } from "@/lib/units";
import type { HistoryItem } from "@/lib/workouts/queries";
import { formatElapsed } from "@/lib/workouts/viewModel";

const fmtDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** Finished workouts as cards: name, date, time, volume, sets and the exercises done. */
export function HistoryList({ items, units }: { items: readonly HistoryItem[]; units: Units }) {
  return (
    <ul className="grid gap-2">
      {items.map((w) => (
        <li key={w.id}>
          <Link href={`/workout/history/${w.id}`} className="block rounded-xl border bg-card px-4 py-3 transition-colors hover:bg-muted/50">
            <span className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-medium">{w.name}</span>
              <span className="shrink-0 text-sm text-muted-foreground">{fmtDay(w.performedOn)}</span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </span>
            <span className="mt-1 flex flex-wrap gap-x-4 text-sm text-muted-foreground tabular-nums">
              {w.durationSeconds !== null && <span>{formatElapsed(w.durationSeconds)}</span>}
              <span>{formatVolume(w.volumeKg, units.weight)}</span>
              <span>
                {w.setsDone} {w.setsDone === 1 ? "set" : "sets"}
              </span>
            </span>
            {w.exercises.length > 0 && (
              <span className="mt-1 block truncate text-xs text-muted-foreground">
                {w.exercises.slice(0, 4).join(", ")}
                {w.exercises.length > 4 && ` +${w.exercises.length - 4} more`}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
