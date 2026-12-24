import { splitByDayType, type DayTypeSplit, type Goal, type Sex } from "@/lib/nutrition";
import { isTrainingFocus, liftingDays, type CardioType, type Level, type ProgramInput } from "@/lib/training";
import { CARDIO_TYPES, EXPERIENCE_LEVELS, GOALS } from "@/lib/validation/onboarding";
import type { Tables } from "@/types/database";

/** Training vs rest-day targets for a plan; "training days" means lifting days (7 → 6 + recovery). */
export function dayTypesFor(input: { calorieTarget: number; carbG: number; trainingDays: number; sex: Sex }): DayTypeSplit {
  return splitByDayType({
    calorieTarget: input.calorieTarget,
    carbG: input.carbG,
    liftingDays: liftingDays(input.trainingDays).length,
    sex: input.sex,
  });
}

export function dayTypeColumns(split: DayTypeSplit) {
  return {
    training_day_calories: split.training.calories,
    rest_day_calories: split.rest.calories,
    training_day_carb_g: split.training.carbG,
    rest_day_carb_g: split.rest.carbG,
  };
}

const isGoal = (v: string): v is Goal => (GOALS as readonly string[]).includes(v);
const isLevel = (v: string | null | undefined): v is Level => !!v && (EXPERIENCE_LEVELS as readonly string[]).includes(v);
const isCardio = (v: string): v is CardioType => (CARDIO_TYPES as readonly string[]).includes(v);

/** Rebuilds the generator input from a stored plan (for plans created before Phase 2). */
export function programInputFromPlan(
  plan: Pick<Tables<"plans">, "training_days" | "minutes_per_session" | "goal" | "cardio_types"> & { training_focus?: string | null },
  experience: string | null | undefined,
  schedule?: { gymDays: number[]; cardioDays: Partial<Record<CardioType, number[]>> } | null,
): ProgramInput {
  if (!isGoal(plan.goal)) throw new RangeError("plan has an unknown goal");
  return {
    trainingDays: plan.training_days,
    minutesPerSession: plan.minutes_per_session,
    goal: plan.goal,
    experience: isLevel(experience) ? experience : "beginner",
    cardioTypes: plan.cardio_types.filter(isCardio),
    // Phase 19: the plan's training focus; missing or unknown = today's numbers.
    focus: isTrainingFocus(plan.training_focus) ? plan.training_focus : "muscle",
    ...(schedule && schedule.gymDays.length === plan.training_days
      ? { gymDays: schedule.gymDays, cardioDays: schedule.cardioDays }
      : {}),
  };
}

/**
 * Whether a freshly built program uses exactly the stored program's exercises (same days, same order). Used by
 * "Rebuild my plan" (Phase 19) so a rebuild that changes nothing doesn't add another identical plan version.
 */
export function sameProgramExercises(
  built: { sessions: readonly { dayOfWeek: number; exercises: readonly { slug: string }[] }[] },
  stored: readonly { day_of_week: number; exercises: readonly { exercise_slug: string }[] }[],
): boolean {
  const key = (rows: [number, string[]][]) =>
    JSON.stringify([...rows].sort((a, b) => a[0] - b[0]));
  return (
    key(built.sessions.map((s) => [s.dayOfWeek, s.exercises.map((e) => e.slug)])) ===
    key(stored.map((s) => [s.day_of_week, s.exercises.map((e) => e.exercise_slug)]))
  );
}

