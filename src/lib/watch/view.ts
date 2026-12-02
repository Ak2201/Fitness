import type { SetType } from "@/lib/workouts/records";
import type { SetValues, TrackingType } from "@/lib/workouts/tracking";
import type { LoggerExercise, SavedSet } from "@/lib/workouts/viewModel";

/**
 * What the Apple Watch shows for each exercise: one row per set with its type, the server-decided target,
 * last time's matching working set ("previous") and what's already logged. Weights are kg and distances
 * metres; the watch converts them for display with the user's units.
 */
export interface WatchSet {
  setNumber: number;
  setType: SetType;
  target: SetValues | null;
  previous: SetValues | null;
  saved: SetValues | null;
}

export interface WatchExercise {
  slug: string;
  name: string;
  trackingType: TrackingType;
  position: number;
  restSeconds: number;
  supersetGroup: number | null;
  repMin: number | null;
  repMax: number | null;
  /** Why the targets are what they are ("Hit 8 on every set last time"). */
  note: string | null;
  sets: WatchSet[];
}

const values = (v: { weightKg?: number | null; reps?: number | null; durationSeconds?: number | null; distanceM?: number | null }): SetValues => ({
  weightKg: v.weightKg ?? null,
  reps: v.reps ?? null,
  durationSeconds: v.durationSeconds ?? null,
  distanceM: v.distanceM ?? null,
});
const fromSaved = (s: SavedSet): SetValues => values({ weightKg: s.weight_kg, reps: s.reps, durationSeconds: s.duration_seconds, distanceM: s.distance_m });

export function watchExercises(exercises: readonly LoggerExercise[]): WatchExercise[] {
  return [...exercises]
    .sort((a, b) => a.position - b.position)
    .map((ex) => {
      const planned = Math.max(ex.targetSets, ...ex.targets.map((t) => t.setNumber), 0);
      const numbers = [...new Set([...Array.from({ length: planned }, (_, i) => i + 1), ...ex.saved.map((s) => s.set_number)])].sort((a, b) => a - b);
      let working = 0;
      const sets = numbers.map((n): WatchSet => {
        const target = ex.targets.find((t) => t.setNumber === n);
        const saved = ex.saved.find((s) => s.set_number === n);
        const setType: SetType = saved?.set_type ?? target?.setType ?? "normal";
        const previous = setType === "warmup" ? null : (ex.previous[working++] ?? null);
        return {
          setNumber: n,
          setType,
          target: target ? values(target) : null,
          previous: previous ? values(previous) : null,
          saved: saved ? fromSaved(saved) : null,
        };
      });
      return {
        slug: ex.slug,
        name: ex.name,
        trackingType: ex.trackingType,
        position: ex.position,
        restSeconds: ex.restSeconds,
        supersetGroup: ex.supersetGroup,
        repMin: ex.repMin,
        repMax: ex.repMax,
        note: ex.explanation,
        sets,
      };
    });
}
