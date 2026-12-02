import { addDays } from "@/lib/nutrition";
import { estimateActivityKcal, STRENGTH_SESSION_MET } from "./met";

export interface DayInputs {
  date: string;
  /** Null when nothing was logged that day (so we don't show a fake huge deficit). */
  intakeKcal: number | null;
  /** Apple Health active energy for the day, if imported (already includes Watch workouts). */
  appleActiveKcal: number | null;
  manualKcal: number;
  importedWorkoutKcal: number;
  strengthMinutes: number;
}

export interface PlanEnergy {
  bmr: number;
  tdee: number;
  calorieTarget: number;
  weightKg: number;
}

export interface DayBalance {
  date: string;
  intake: number | null;
  bmr: number;
  /** Everyday movement + exercise. */
  activity: number;
  burned: number;
  /** intake − burned; negative = deficit. Null when no food was logged. */
  balance: number | null;
  /** "apple" when measured active energy was used; "estimate" when everyday movement came from the plan. */
  basis: "apple" | "estimate";
}

/**
 * Daily balance = intake − (BMR + activity + exercise).
 * - With Apple active energy: activity = that number (it already includes Watch workouts and gym
 *   sessions) + manual activities, which aren't in Apple's data.
 * - Without it: everyday movement is estimated as TDEE − BMR from the plan, plus manual activities,
 *   imported workouts, and logged gym sessions (resistance-training MET × duration).
 */
export function dayBalance(d: DayInputs, plan: PlanEnergy): DayBalance {
  let activity: number;
  let basis: DayBalance["basis"];
  if (d.appleActiveKcal !== null) {
    activity = d.appleActiveKcal + d.manualKcal;
    basis = "apple";
  } else {
    const everyday = Math.max(0, plan.tdee - plan.bmr);
    const gym = estimateActivityKcal(STRENGTH_SESSION_MET, plan.weightKg, d.strengthMinutes);
    activity = everyday + d.manualKcal + d.importedWorkoutKcal + gym;
    basis = "estimate";
  }
  const burned = Math.round(plan.bmr + activity);
  return {
    date: d.date,
    intake: d.intakeKcal === null ? null : Math.round(d.intakeKcal),
    bmr: plan.bmr,
    activity: Math.round(activity),
    burned,
    balance: d.intakeKcal === null ? null : Math.round(d.intakeKcal - burned),
    basis,
  };
}

/** The daily balance the plan aims for (negative for a cut). */
export const plannedBalance = (plan: PlanEnergy) => plan.calorieTarget - plan.tdee;

/** Consecutive dates ending at `today`, oldest first. */
export function lastNDays(today: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)));
}

/** Mean balance over days with food logged; null if none. */
export function averageBalance(days: readonly DayBalance[]): number | null {
  const logged = days.filter((d) => d.balance !== null);
  if (logged.length === 0) return null;
  return Math.round(logged.reduce((t, d) => t + d.balance!, 0) / logged.length);
}

/**
 * Calories burned by activity for the Food screen's "burned": Apple active energy (which already
 * includes Watch workouts) plus manual entries; without Apple data, logged and imported activities
 * plus gym sessions. Everyday movement isn't counted here (it's already in the calorie target).
 */
export function activityBurned(d: DayInputs, weightKg: number | null): number {
  if (d.appleActiveKcal !== null) return Math.round(d.appleActiveKcal + d.manualKcal);
  const gym = weightKg ? estimateActivityKcal(STRENGTH_SESSION_MET, weightKg, d.strengthMinutes) : 0;
  return Math.round(d.manualKcal + d.importedWorkoutKcal + gym);
}
