import { z } from "zod";
import { ageFromDob, parseISODate, targetWeightFromBodyFat } from "@/lib/nutrition";
import { TRAINING_FOCUSES } from "@/lib/training/focus";


export const SEXES = ["male", "female"] as const;
export const ACTIVITY_LEVELS = ["sedentary", "light", "moderate", "very_active"] as const;
export const GOALS = ["lose", "maintain", "gain"] as const;
export const EXPERIENCE_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export { TRAINING_FOCUSES };
/** Keep in sync with the `plans.cardio_types` check constraint in the init migration. */
export const CARDIO_TYPES = [
  "walking",
  "running",
  "cycling",
  "swimming",
  "rowing",
  "elliptical",
  "hiit",
  "badminton",
  "other",
] as const;

export const MIN_AGE = 13;
/** Rates above this are rejected outright (aggressive-but-possible rates are only flagged). */
export const MAX_WEEKLY_RATE_KG = 2;

function rateTooHigh(weightKg: number, targetKg: number, weeks: number | undefined): boolean {
  return weeks !== undefined && weeks > 0 && Math.abs(weightKg - targetKg) / weeks > MAX_WEEKLY_RATE_KG;
}

const RATE_MSG = `That's more than ${MAX_WEEKLY_RATE_KG} kg per week. Choose a longer timeline.`;
export const MAX_AGE = 100;

const num = (min: number, max: number, label: string) =>
  z
    .number({ error: `Enter ${label}` })
    .min(min, `${label} must be at least ${min}`)
    .max(max, `${label} must be at most ${max}`);

const int = (min: number, max: number, label: string) => num(min, max, label).int(`${label} must be a whole number`);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date");

/** Which fields each wizard step owns — used to validate one step at a time. */
export const STEP_FIELDS = {
  about: ["displayName", "dateOfBirth", "sex", "heightCm", "activityLevel"],
  body: ["weightKg", "bodyFatPct"],
  goal: ["goal", "targetType", "targetWeightKg", "targetBodyFatPct", "timelineWeeks"],
  training: ["gymDays", "trainingDays", "minutesPerSession", "experienceLevel", "trainingFocus", "cardioTypes", "cardioDays"],
} as const;

export interface GoalFields {
  weightKg: number;
  bodyFatPct?: number;
  goal: (typeof GOALS)[number];
  targetType: "weight" | "bodyFat";
  targetWeightKg?: number;
  targetBodyFatPct?: number;
  timelineWeeks?: number;
}

export interface FieldIssue {
  path: keyof GoalFields;
  message: string;
}

/**
 * Cross-field checks for the goal step. Exported separately because zod skips object-level
 * refinements while any field is invalid, and the wizard needs these on step 3.
 */
export function goalIssues(v: GoalFields): FieldIssue[] {
  if (v.goal === "maintain") return [];
  const issues: FieldIssue[] = [];

  if (v.timelineWeeks === undefined) {
    issues.push({ path: "timelineWeeks", message: "Enter a timeline in weeks" });
  }

  const wantsLower = v.goal === "lose";
  const directionMsg = wantsLower ? "must be below your current" : "must be above your current";

  if (v.targetType === "weight") {
    if (v.targetWeightKg === undefined) {
      issues.push({ path: "targetWeightKg", message: "Enter a target weight" });
    } else if (wantsLower ? v.targetWeightKg >= v.weightKg : v.targetWeightKg <= v.weightKg) {
      issues.push({ path: "targetWeightKg", message: `Target ${directionMsg} weight` });
    } else if (rateTooHigh(v.weightKg, v.targetWeightKg, v.timelineWeeks)) {
      issues.push({ path: "timelineWeeks", message: RATE_MSG });
    }
    return issues;
  }

  if (v.bodyFatPct === undefined) {
    issues.push({ path: "bodyFatPct", message: "Enter your current body fat to use a body-fat target" });
  }
  if (v.targetBodyFatPct === undefined) {
    issues.push({ path: "targetBodyFatPct", message: "Enter a target body fat %" });
  } else if (v.bodyFatPct !== undefined) {
    const implied = targetWeightFromBodyFat(v.weightKg, v.bodyFatPct, v.targetBodyFatPct);
    if (wantsLower ? implied >= v.weightKg : implied <= v.weightKg) {
      issues.push({ path: "targetBodyFatPct", message: `Target ${directionMsg} body fat` });
    } else if (rateTooHigh(v.weightKg, implied, v.timelineWeeks)) {
      issues.push({ path: "timelineWeeks", message: RATE_MSG });
    }
  }
  return issues;
}

/**
 * Onboarding schema. `today` (YYYY-MM-DD) is injected so age checks are deterministic
 * and identical on client and server.
 */
export function makeOnboardingSchema(today: string) {
  const dateOfBirth = isoDate.superRefine((dob, ctx) => {
    try {
      parseISODate(dob);
      const age = ageFromDob(dob, today);
      if (age < MIN_AGE || age > MAX_AGE) {
        ctx.addIssue({ code: "custom", message: `Age must be between ${MIN_AGE} and ${MAX_AGE}` });
      }
    } catch {
      ctx.addIssue({ code: "custom", message: "Use a valid date in the past" });
    }
  });

  return z
    .object({
      displayName: z.string().trim().max(80, "Name is too long").optional(),
      dateOfBirth,
      sex: z.enum(SEXES, { error: "Choose one" }),
      heightCm: num(100, 250, "Height"),
      activityLevel: z.enum(ACTIVITY_LEVELS, { error: "Choose one" }),

      weightKg: num(25, 350, "Weight"),
      bodyFatPct: num(2, 70, "Body fat").optional(),

      goal: z.enum(GOALS, { error: "Choose a goal" }),
      targetType: z.enum(["weight", "bodyFat"]),
      targetWeightKg: num(25, 350, "Target weight").optional(),
      targetBodyFatPct: num(2, 70, "Target body fat").optional(),
      timelineWeeks: int(1, 104, "Timeline").optional(),

      trainingDays: int(1, 7, "Training days"),
      minutesPerSession: int(15, 180, "Minutes"),
      experienceLevel: z.enum(EXPERIENCE_LEVELS, { error: "Choose one" }),
      /** Phase 19: what matters most in the gym; changes only sets × reps × rest. Missing = "muscle" (today's numbers). */
      trainingFocus: z.enum(TRAINING_FOCUSES, { error: "Choose one" }).default("muscle"),
      cardioTypes: z
        .array(z.enum(CARDIO_TYPES))
        .max(CARDIO_TYPES.length)
        .refine((a) => new Set(a).size === a.length, "Duplicate cardio types"),
      gymDays: z
        .array(z.number().int().min(1).max(7))
        .min(1, "Pick at least one gym day")
        .max(7)
        .refine((a) => new Set(a).size === a.length, "Each day only once"),
      cardioDays: z
        .partialRecord(
          z.enum(CARDIO_TYPES),
          z.array(z.number().int().min(1).max(7)).max(7).refine((a) => new Set(a).size === a.length, "Each day only once"),
        )
        .optional(),
    })
    .superRefine((v, ctx) => {
      if (v.gymDays.length !== v.trainingDays) {
        ctx.addIssue({ code: "custom", path: ["gymDays"], message: "Gym days don't match the number of training days" });
      }
      for (const issue of goalIssues(v)) {
        ctx.addIssue({ code: "custom", path: [issue.path], message: issue.message });
      }
    });
}

export type OnboardingSchema = ReturnType<typeof makeOnboardingSchema>;
export type OnboardingValues = z.infer<OnboardingSchema>;
