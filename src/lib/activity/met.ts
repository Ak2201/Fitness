/**
 * MET values from the 2024 Adult Compendium of Physical Activities (pacompendium.com).
 * Compendium codes are noted so each value can be traced. Where the Compendium has no entry
 * for an intensity, the nearest labelled entry is reused (noted inline).
 */
export const ACTIVITY_TYPES = [
  "walking",
  "running",
  "cycling",
  "swimming",
  "rowing",
  "elliptical",
  "hiit",
  "badminton",
  "strength",
  "yoga",
  "other",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const INTENSITIES = ["light", "moderate", "vigorous"] as const;
export type Intensity = (typeof INTENSITIES)[number];

export const ACTIVITY_LABELS: Record<ActivityType, string> = {
  walking: "Walking",
  running: "Running",
  cycling: "Cycling",
  swimming: "Swimming",
  rowing: "Rowing",
  elliptical: "Elliptical",
  hiit: "HIIT",
  badminton: "Badminton",
  strength: "Strength training",
  yoga: "Yoga",
  other: "Other",
};

export const INTENSITY_HINTS: Record<ActivityType, Record<Intensity, string>> = {
  walking: { light: "~2.5 mph, easy", moderate: "~3 mph", vigorous: "Brisk, 3.5+ mph" },
  running: { light: "Jog, ~5 mph", moderate: "~6 mph", vigorous: "~7.5 mph" },
  cycling: { light: "Leisure, <10 mph", moderate: "12–14 mph", vigorous: "14–16 mph" },
  swimming: { light: "Slow laps", moderate: "Steady laps", vigorous: "Fast laps" },
  rowing: { light: "Easy erg", moderate: "Steady erg", vigorous: "Hard erg" },
  elliptical: { light: "Easy", moderate: "Moderate", vigorous: "Hard" },
  hiit: { light: "Easy intervals", moderate: "Moderate intervals", vigorous: "Burpees, Tabata" },
  badminton: { light: "Social, casual", moderate: "Competitive", vigorous: "Match play" },
  strength: { light: "Light weights", moderate: "General gym session", vigorous: "Heavy / powerlifting" },
  yoga: { light: "Gentle", moderate: "Hatha", vigorous: "Hatha" },
  other: { light: "Light effort", moderate: "Moderate effort", vigorous: "Hard effort" },
};

/** [MET, Compendium code] per intensity. */
export const MET_TABLE: Record<ActivityType, Record<Intensity, [number, string]>> = {
  walking: { light: [3.0, "17170"], moderate: [3.8, "17190"], vigorous: [4.8, "17200"] },
  running: { light: [8.5, "12030"], moderate: [9.3, "12050"], vigorous: [11.8, "12080"] },
  cycling: { light: [4.0, "01010"], moderate: [8.0, "01030"], vigorous: [10.0, "01040"] },
  swimming: { light: [5.8, "18240"], moderate: [5.8, "18240"], vigorous: [9.8, "18230"] },
  rowing: { light: [5.0, "02071"] /* no light entry */, moderate: [5.0, "02071"], vigorous: [7.3, "02070"] },
  elliptical: { light: [5.0, "02048"] /* no light entry */, moderate: [5.0, "02048"], vigorous: [9.0, "02049"] },
  hiit: { light: [7.0, "02210"] /* no light entry */, moderate: [7.0, "02210"], vigorous: [11.0, "02214"] },
  badminton: { light: [5.5, "15030"], moderate: [7.0, "15020"], vigorous: [9.0, "15025"] },
  strength: { light: [3.5, "02054"], moderate: [3.5, "02054"], vigorous: [6.0, "02050"] },
  yoga: { light: [2.3, "02150"], moderate: [2.3, "02150"], vigorous: [2.3, "02150"] },
  other: { light: [3.5, "02034"], moderate: [5.0, "02035"], vigorous: [7.5, "02040"] }, // circuit training
};

export function metFor(type: ActivityType, intensity: Intensity): number {
  return MET_TABLE[type][intensity][0];
}

/**
 * Calories burned *above resting*: (MET − 1) × weight (kg) × hours. Resting energy is left out
 * because BMR is already counted separately in the daily balance. Always an estimate.
 */
export function estimateActivityKcal(met: number, weightKg: number, minutes: number): number {
  if (![met, weightKg, minutes].every((n) => Number.isFinite(n) && n > 0)) return 0;
  return Math.round(Math.max(0, met - 1) * weightKg * (minutes / 60));
}

/** Gym sessions logged in the workout tracker, estimated as general resistance training. */
export const STRENGTH_SESSION_MET = MET_TABLE.strength.moderate[0];
