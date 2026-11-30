import type { ActivityType } from "./met";

const MAP: Record<string, ActivityType> = {
  Walking: "walking",
  Hiking: "walking",
  Running: "running",
  Cycling: "cycling",
  HandCycling: "cycling",
  Swimming: "swimming",
  Rowing: "rowing",
  Elliptical: "elliptical",
  HighIntensityIntervalTraining: "hiit",
  MixedCardio: "hiit",
  CrossTraining: "hiit",
  Badminton: "badminton",
  TraditionalStrengthTraining: "strength",
  FunctionalStrengthTraining: "strength",
  CoreTraining: "strength",
  Yoga: "yoga",
};

/** "HKWorkoutActivityTypeFunctionalStrengthTraining" → "FunctionalStrengthTraining" */
const stripPrefix = (raw: string) => raw.replace(/^HKWorkoutActivityType/, "");

export function mapAppleWorkoutType(raw: string): ActivityType {
  return MAP[stripPrefix(raw)] ?? "other";
}

/** Human label from Apple's identifier: "FunctionalStrengthTraining" → "Functional Strength Training". */
export function appleWorkoutName(raw: string): string {
  const name = stripPrefix(raw)
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .trim();
  return name.slice(0, 60) || "Workout";
}
