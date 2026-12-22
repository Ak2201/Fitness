import { ChartNoAxesColumn } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress";
import type { MuscleShare } from "@/lib/workouts/stats";
import { cn } from "@/lib/utils";

export const muscleName = (m: string) => (m.charAt(0).toUpperCase() + m.slice(1)).replace(/_/g, " ");

/** Share of working sets per muscle as labelled bars (the numbers are always shown, so no separate table). */
export function MuscleSplit({ muscles, empty = "No working sets in this period." }: { muscles: MuscleShare[]; empty?: string }) {
  if (muscles.length === 0)
    return (
      <EmptyState icon={ChartNoAxesColumn} compact>
        {empty}
      </EmptyState>
    );
  const top = muscles[0].sets;
  return (
    <ul className="grid gap-2.5" aria-label="Sets per muscle">
      {muscles.map((m, i) => (
        <li key={m.muscle} className="grid grid-cols-[6.5rem_minmax(0,1fr)_4.5rem] items-center gap-2 text-sm">
          <span className={cn("truncate", i === 0 && "font-semibold")}>{muscleName(m.muscle)}</span>
          <ProgressBar decorative value={Math.max(0.04, m.sets / top)} fillClassName="bg-(--viz-series-1)" />
          <span className="text-right tabular-nums">
            {m.sets} <span className="text-muted-foreground">· {Math.round(m.share * 100)}%</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
