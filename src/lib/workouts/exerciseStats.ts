import type { PastSession } from "@/lib/training/overload";
import { estimate1RM } from "./e1rm";

export interface ExercisePoint {
  date: string;
  e1rm: number | null;
  heaviestKg: number;
  volumeKg: number;
  /** Best set by estimated 1RM, e.g. "80 × 8". */
  bestSet: string;
}

/** One point per session (oldest first) for the exercise detail charts. Sessions are working sets only. */
export function exercisePoints(sessionsNewestFirst: readonly PastSession[]): ExercisePoint[] {
  return [...sessionsNewestFirst].reverse().map((s) => {
    let best: { w: number; r: number; e: number } | null = null;
    for (const set of s.sets) {
      const e = estimate1RM(set.weightKg, set.reps) ?? set.weightKg;
      if (!best || e > best.e) best = { w: set.weightKg, r: set.reps, e };
    }
    const e1rms = s.sets.map((x) => estimate1RM(x.weightKg, x.reps)).filter((x): x is number => x !== null);
    return {
      date: s.date,
      e1rm: e1rms.length ? Math.max(...e1rms) : null,
      heaviestKg: Math.max(0, ...s.sets.map((x) => x.weightKg)),
      volumeKg: Math.round(s.sets.reduce((t, x) => t + x.weightKg * x.reps, 0)),
      bestSet: best ? `${best.w} × ${best.r}` : "–",
    };
  });
}
