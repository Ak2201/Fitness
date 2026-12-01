import type { MuscleShare } from "@/lib/workouts/stats";

export const muscleName = (m: string) => (m.charAt(0).toUpperCase() + m.slice(1)).replace(/_/g, " ");

/** Share of working sets per muscle as labelled bars (the numbers are always shown, so no separate table). */
export function MuscleSplit({ muscles, empty = "No working sets in this period." }: { muscles: MuscleShare[]; empty?: string }) {
  if (muscles.length === 0) return <p className="py-4 text-center text-sm text-muted-foreground">{empty}</p>;
  const top = muscles[0].sets;
  return (
    <ul className="grid gap-2" aria-label="Sets per muscle">
      {muscles.map((m) => (
        <li key={m.muscle} className="grid grid-cols-[6.5rem_minmax(0,1fr)_4.5rem] items-center gap-2 text-sm">
          <span className="truncate">{muscleName(m.muscle)}</span>
          <span className="h-3 rounded-full bg-muted" aria-hidden>
            <span className="block h-3 rounded-full" style={{ width: `${Math.max(4, (m.sets / top) * 100)}%`, background: "var(--viz-series-1)" }} />
          </span>
          <span className="text-right tabular-nums">
            {m.sets} <span className="text-muted-foreground">· {Math.round(m.share * 100)}%</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
