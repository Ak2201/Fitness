export type Sex = "male" | "female";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "very_active";
export type Goal = "lose" | "maintain" | "gain";

/**
 * Safety flags are surfaced to the user; values are never silently clamped
 * except where the spec mandates a cap (and then a flag records it).
 */
export type SafetyFlag =
  | "DEFICIT_CAPPED"
  | "SURPLUS_CAPPED"
  | "BELOW_SAFE_MINIMUM"
  | "CARBS_NEGATIVE"
  | "AGGRESSIVE_RATE"
  | "UNDER_18";
