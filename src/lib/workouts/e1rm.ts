/** Above this many reps, rep-max formulas get unreliable, so those sets don't count toward e1RM. */
export const MAX_REPS_FOR_E1RM = 12;

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Estimated one-rep max (Epley): weight × (1 + reps / 30). A single rep counts as the weight itself. */
export function estimate1RM(weightKg: number, reps: number): number | null {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps < 1 || reps > MAX_REPS_FOR_E1RM) return null;
  if (reps === 1) return round1(weightKg);
  return round1(weightKg * (1 + reps / 30));
}

export interface SetForStats {
  weightKg: number;
  reps: number;
  isWarmup: boolean;
}

/** Best e1RM among working sets, or null if none qualify. */
export function bestE1RM(sets: readonly SetForStats[]): number | null {
  let best: number | null = null;
  for (const s of sets) {
    if (s.isWarmup) continue;
    const e = estimate1RM(s.weightKg, s.reps);
    if (e !== null && (best === null || e > best)) best = e;
  }
  return best;
}
