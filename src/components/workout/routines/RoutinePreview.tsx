import { Link2, Timer } from "lucide-react";
import { formatRest } from "@/lib/training/format";
import type { Units } from "@/lib/units";
import { describeRoutineSet } from "@/lib/workouts/routineForm";
import { normalizeSupersets, type RoutineSet } from "@/lib/workouts/routines";
import type { TrackingType } from "@/lib/workouts/tracking";
import { cn } from "@/lib/utils";

export interface PreviewExercise {
  key: string;
  name: string;
  trackingType: TrackingType;
  supersetGroup: number | null;
  restSeconds: number;
  notes: string | null;
  sets: readonly RoutineSet[];
}

const TYPE_TAG = { warmup: "W", drop: "D", failure: "F" } as const;

/** A routine's exercises and sets, read-only (Explore programs and shared links). No hooks: server or client. */
export function RoutinePreview({ exercises, units, headingLevel = 3 }: { exercises: readonly PreviewExercise[]; units: Units; headingLevel?: 2 | 3 }) {
  const groups = normalizeSupersets(exercises.map((e) => e.supersetGroup));
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <ol className="grid gap-3">
      {exercises.map((e, i) => {
        let n = 0;
        return (
          <li key={e.key} className={cn("overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card", groups[i] !== null && "border-l-4 border-l-info-text")}>
            <div className="grid gap-0.5 border-b border-border/70 px-4 py-3">
              {groups[i] !== null && (
                <p className="flex items-center gap-1 text-xs font-semibold text-info-text">
                  <Link2 className="size-3.5" aria-hidden /> Superset {String.fromCharCode(64 + groups[i]!)}
                </p>
              )}
              <Heading className="text-[15px] leading-5 font-semibold break-words">{e.name}</Heading>
              <p className="flex items-center gap-1 text-[13px] leading-[18px] text-muted-foreground tabular-nums">
                <Timer className="size-3.5 text-brand-text" aria-hidden /> Rest {e.restSeconds === 0 ? "off" : formatRest(e.restSeconds)}
              </p>
              {e.notes && <p className="mt-1 text-sm break-words">{e.notes}</p>}
            </div>
            <ol className="divide-y divide-border/70 text-sm">
              {e.sets.map((s, j) => (
                <li key={j} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 tabular-nums">
                  <span className="shrink-0 text-muted-foreground">Set {s.type === "warmup" ? "W" : (++n, s.type === "normal" ? n : TYPE_TAG[s.type])}</span>
                  <span className="min-w-0 text-right font-medium">{describeRoutineSet(e.trackingType, s, units)}</span>
                </li>
              ))}
            </ol>
          </li>
        );
      })}
    </ol>
  );
}
