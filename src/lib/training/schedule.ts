/** 1 = Monday … 7 = Sunday (ISO weekday). */
export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const LIFTING_DAYS: Record<number, number[]> = {
  1: [1],
  2: [1, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 5, 6],
  6: [1, 2, 3, 4, 5, 6],
  7: [1, 2, 3, 4, 5, 6],
};

/** Which weekdays get a lifting session, spread to allow recovery. */
export function liftingDays(trainingDays: number): number[] {
  const days = LIFTING_DAYS[trainingDays];
  if (!days) throw new RangeError("trainingDays must be a whole number from 1 to 7");
  return [...days];
}

/** Asking for 7 days gives a Sunday recovery day instead of a 7th lifting day. */
export function recoveryDayFor(trainingDays: number): number | null {
  return trainingDays === 7 ? 7 : null;
}

/** JavaScript Date#getDay (0 = Sunday) → ISO weekday (1 = Monday … 7 = Sunday). */
export function isoWeekday(date: Date): number {
  const d = date.getDay();
  return d === 0 ? 7 : d;
}
