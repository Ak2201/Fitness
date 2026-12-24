import { z } from "zod";

/**
 * Quick workout choices (Phase 19): what the sheet on the Workout tab sends. Client-safe (no exercise library here),
 * so the sheet can use the labels and the same schema the server checks with. The server rebuilds the session from
 * these choices every time (preview and start); it never takes exercises, sets or targets from the client.
 */

export const QUICK_FOCUSES = ["full_body", "upper", "lower", "push", "pull", "muscles"] as const;
export type QuickFocus = (typeof QUICK_FOCUSES)[number];

export const QUICK_FOCUS_LABELS: Record<QuickFocus, string> = {
  full_body: "Full body",
  upper: "Upper",
  lower: "Lower",
  push: "Push",
  pull: "Pull",
  muscles: "Pick muscles",
};

export const QUICK_MUSCLES = ["chest", "back", "shoulders", "arms", "legs", "glutes", "abs"] as const;
export type QuickMuscle = (typeof QUICK_MUSCLES)[number];

export const QUICK_MUSCLE_LABELS: Record<QuickMuscle, string> = {
  chest: "Chest",
  back: "Back",
  shoulders: "Shoulders",
  arms: "Arms",
  legs: "Legs",
  glutes: "Glutes",
  abs: "Abs",
};

export const QUICK_MINUTES = [20, 30, 45, 60, 90] as const;
export type QuickMinutes = (typeof QUICK_MINUTES)[number];

/** "mine" = your saved equipment (More → Workout settings); "bodyweight" = nothing, for this one session. */
export const QUICK_PLACES = ["mine", "bodyweight"] as const;
export type QuickPlace = (typeof QUICK_PLACES)[number];

/** Cardio types that make a short finisher (badminton, swimming and "other" don't). */
export const FINISHER_TYPES = ["walking", "running", "cycling", "rowing", "elliptical", "hiit"] as const;
export type FinisherType = (typeof FINISHER_TYPES)[number];

export const FINISHER_LABELS: Record<FinisherType, string> = {
  walking: "Walk",
  running: "Run",
  cycling: "Bike",
  rowing: "Row",
  elliptical: "Elliptical",
  hiit: "Intervals",
};

export const FINISHER_MINUTES = [5, 10, 15] as const;
export const FINISHER_MIN = 5;
export const FINISHER_MAX = 15;

/** Shuffle steps and per-exercise swaps are small whole numbers; the bounds just keep input sane. */
export const MAX_VARIANT = 999;
export const MAX_SWAP = 99;
/** Slot lists are at most this long (templates have 8–10 slots; muscle picks are cycled up to this). */
export const MAX_SLOTS = 16;

export const quickChoicesSchema = z
  .object({
    focus: z.enum(QUICK_FOCUSES),
    muscles: z
      .array(z.enum(QUICK_MUSCLES))
      .max(QUICK_MUSCLES.length)
      .refine((a) => new Set(a).size === a.length, "Each muscle once")
      .default([]),
    minutes: z.literal(QUICK_MINUTES),
    place: z.enum(QUICK_PLACES),
    variant: z.number().int().min(0).max(MAX_VARIANT).default(0),
    /** Per slot (index into the slot list): how many times that exercise was swapped. */
    swaps: z.array(z.number().int().min(0).max(MAX_SWAP)).max(MAX_SLOTS).default([]),
    finisher: z
      .object({
        type: z.enum(FINISHER_TYPES),
        minutes: z.number().int().min(FINISHER_MIN).max(FINISHER_MAX),
      })
      .nullable()
      .default(null),
  })
  .refine((v) => v.focus !== "muscles" || v.muscles.length > 0, { message: "Pick at least one muscle.", path: ["muscles"] });

export type QuickChoices = z.infer<typeof quickChoicesSchema>;
