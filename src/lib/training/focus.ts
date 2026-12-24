import type { Level } from "./library";

/** Training focus (Phase 19). Keep in sync with the `plans.training_focus` check constraint. */
export const TRAINING_FOCUSES = ["muscle", "strength", "fat_loss", "general"] as const;
export type TrainingFocus = (typeof TRAINING_FOCUSES)[number];
export const DEFAULT_TRAINING_FOCUS: TrainingFocus = "muscle";

export const isTrainingFocus = (v: unknown): v is TrainingFocus => typeof v === "string" && (TRAINING_FOCUSES as readonly string[]).includes(v);

/** What a focus does to the plan's sets, reps and rest, in plain words (plan page). Matches `prescribe`. */
export function focusChanges(focus: TrainingFocus, level: Level): string {
  if (level === "beginner") {
    return focus === "strength"
      ? "Main lifts at 5–8 reps. Everything else keeps the gentler beginner ranges."
      : "As a beginner you keep the gentler beginner ranges whatever the focus; it starts to matter once you move up a level.";
  }
  switch (focus) {
    case "muscle":
      return "Main lifts 6–8 reps, other compound lifts 8–12, isolation 10–15.";
    case "strength":
      return "Main lifts 3–5 reps with one extra set and 3 min rest, other compound lifts 6–8, isolation 8–12.";
    case "fat_loss":
      return "Main lifts 8–10 reps, other compound lifts 10–12, isolation 12–15, with 30 s less rest everywhere.";
    case "general":
      return "Main lifts 8–12 reps, other compound lifts 10–12, isolation 12–15 with one set fewer; 60–90 s rest.";
  }
}
