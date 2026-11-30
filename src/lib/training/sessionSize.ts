const WARM_UP_MINUTES = 8;
const SECONDS_PER_WORK_SET = 45;

/**
 * Exercises per session from the minutes available: round((minutes − 10) / 8.5), kept within 3–8.
 * 30 → 3, 45 → 4, 60 → 6, 75 → 8. Longer sessions add sets instead (see extraSetsForMinutes).
 */
export function exerciseCountForMinutes(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes <= 0) throw new RangeError("minutes must be positive");
  return Math.min(8, Math.max(3, Math.round((minutes - 10) / 8.5)));
}

/** Sessions of 90+ minutes get one extra set on their first four exercises. */
export function extraSetsForMinutes(minutes: number): number {
  return minutes >= 90 ? 1 : 0;
}

/** Rough duration: warm-up plus (work + rest) for every set, rounded to whole minutes. */
export function estimateSessionMinutes(exercises: readonly { sets: number; restSeconds: number }[]): number {
  const seconds = exercises.reduce((t, e) => t + e.sets * (SECONDS_PER_WORK_SET + e.restSeconds), 0);
  return Math.round(WARM_UP_MINUTES + seconds / 60);
}
