import type { Pattern } from "./library";

export type SessionType = "full_body" | "upper" | "lower" | "push" | "pull" | "legs";

/**
 * Ordered slots per session type, most important first. A session uses the first N slots,
 * where N comes from the available minutes (see sessionSize.ts). Every template has at least
 * 8 slots so the 8-exercise maximum can always be filled.
 */
export const SESSION_TEMPLATES: Record<SessionType, readonly Pattern[]> = {
  full_body: [
    "squat",
    "horizontal_push",
    "vertical_pull",
    "hinge",
    "vertical_push",
    "horizontal_pull",
    "lateral_delt",
    "biceps",
    "triceps",
    "core",
  ],
  upper: [
    "horizontal_push",
    "horizontal_pull",
    "vertical_push",
    "vertical_pull",
    "lateral_delt",
    "biceps",
    "triceps",
    "rear_delt",
    "chest_iso",
  ],
  lower: ["squat", "hinge", "lunge", "quad_iso", "hamstring_iso", "calf", "glute", "core"],
  push: [
    "horizontal_push",
    "vertical_push",
    "horizontal_push",
    "lateral_delt",
    "chest_iso",
    "triceps",
    "triceps",
    "core",
  ],
  pull: ["vertical_pull", "horizontal_pull", "hinge", "vertical_pull", "rear_delt", "biceps", "biceps", "core"],
  legs: ["squat", "hinge", "lunge", "quad_iso", "hamstring_iso", "calf", "glute", "core"],
};

export const SESSION_TYPE_LABELS: Record<SessionType, string> = {
  full_body: "Full Body",
  upper: "Upper",
  lower: "Lower",
  push: "Push",
  pull: "Pull",
  legs: "Legs",
};
