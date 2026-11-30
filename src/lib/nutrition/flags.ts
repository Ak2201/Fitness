import type { SafetyFlag } from "./types";

/** User-facing copy for each safety flag. Contains no user values. */
export const SAFETY_FLAG_MESSAGES: Record<SafetyFlag, { title: string; body: string }> = {
  DEFICIT_CAPPED: {
    title: "Deficit capped at 1,000 kcal/day",
    body: "Your timeline needs a bigger deficit than we allow, so it will likely take longer than planned.",
  },
  SURPLUS_CAPPED: {
    title: "Surplus capped at 500 kcal/day",
    body: "Gaining faster than this mostly adds fat. Expect the timeline to run longer.",
  },
  BELOW_SAFE_MINIMUM: {
    title: "Below recommended minimum calories",
    body: "This target is under the commonly recommended floor (1,500 kcal men / 1,200 kcal women). Consider a longer timeline or talk to a professional.",
  },
  CARBS_NEGATIVE: {
    title: "Protein and fat use all your calories",
    body: "There's no room left for carbohydrates at this calorie level. Consider a smaller deficit.",
  },
  AGGRESSIVE_RATE: {
    title: "Fast rate of change",
    body: "More than 1% of body weight per week is hard to sustain and can cost muscle. A longer timeline is safer.",
  },
  UNDER_18: {
    title: "Under 18",
    body: "Calorie targets for teenagers should be set with a doctor or dietitian.",
  },
};
