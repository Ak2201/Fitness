import type { ActivityLevel, Goal } from "@/lib/nutrition";
import type { TrainingFocus } from "@/lib/training/focus";
import type { CARDIO_TYPES, EXPERIENCE_LEVELS } from "@/lib/validation/onboarding";

export const ACTIVITY_LABELS: Record<ActivityLevel, { label: string; hint: string }> = {
  sedentary: { label: "Sedentary", hint: "Desk job, little walking" },
  light: { label: "Lightly active", hint: "On your feet some of the day" },
  moderate: { label: "Moderately active", hint: "Lots of walking or an active job" },
  very_active: { label: "Very active", hint: "Physical job or very active lifestyle" },
};

export const GOAL_LABELS: Record<Goal, { label: string; hint: string }> = {
  lose: { label: "Lose fat", hint: "Calorie deficit, keep muscle" },
  maintain: { label: "Maintain", hint: "Stay where you are, get fitter" },
  gain: { label: "Build muscle", hint: "Small surplus, lean gain" },
};

export const EXPERIENCE_LABELS: Record<(typeof EXPERIENCE_LEVELS)[number], { label: string; hint: string }> = {
  beginner: { label: "Beginner", hint: "Under 1 year of regular lifting" },
  intermediate: { label: "Intermediate", hint: "1–3 years" },
  advanced: { label: "Advanced", hint: "3+ years" },
};

/** Training focus (Phase 19): "What matters most in the gym?" */
export const FOCUS_LABELS: Record<TrainingFocus, { label: string; hint: string }> = {
  muscle: { label: "Muscle", hint: "Moderate reps to build size" },
  strength: { label: "Strength", hint: "Heavier main lifts, fewer reps, longer rest" },
  fat_loss: { label: "Fat loss & fitness", hint: "Higher reps, shorter rest" },
  general: { label: "General health", hint: "Comfortable reps, a bit less volume" },
};

export const CARDIO_LABELS: Record<(typeof CARDIO_TYPES)[number], string> = {
  walking: "Walking",
  running: "Running",
  cycling: "Cycling",
  swimming: "Swimming",
  rowing: "Rowing",
  elliptical: "Elliptical",
  hiit: "HIIT",
  badminton: "Badminton",
  other: "Other",
};
