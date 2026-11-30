import { addDays, SAFE_MIN_CALORIES, type Goal, type Sex } from "@/lib/nutrition";
import { linearTrend, type WeighIn } from "@/lib/progress/weight";

export const MIN_PLAN_DAYS = 14;
export const MIN_WEIGH_INS = 8;
export const CHECK_EVERY_DAYS = 7;

export type AdjustmentReason =
  | "not_enough_data"
  | "on_track"
  | "losing_too_slowly"
  | "losing_too_fast"
  | "gaining_too_slowly"
  | "gaining_too_fast"
  | "drifting_down"
  | "drifting_up"
  | "intake_above_target"
  | "intake_below_target"
  | "at_safe_minimum";

export interface AdjustmentInput {
  goal: Goal;
  /** Plan's weekly rate (always positive; the goal gives the direction). */
  weeklyRateKg: number;
  calorieTarget: number;
  sex: Sex;
  planStart: string;
  today: string;
  weighIns: readonly WeighIn[];
  /** Average logged intake over the last 14 days (null when fewer than 7 days were logged). */
  avgIntakeKcal: number | null;
}

export interface AdjustmentDecision {
  deltaKcal: -150 | -100 | 0 | 100 | 150;
  reason: AdjustmentReason;
  observedKgPerWeek: number | null;
  plannedKgPerWeek: number;
  newTarget: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Weekly adaptive calories. The decision is made here with simple linear regression on the weight
 * trend (the AI only explains it):
 * - lose: losing slower than planned by > 0.15 kg/wk → −100 (−150 if ≥ 0.3 behind);
 *         faster by > 0.25 kg/wk, or > 1% of body weight a week → +100 (+150 if ≥ 0.4 ahead)
 * - gain: slower by > 0.1 → +100/150; faster by > 0.2 → −100/150
 * - maintain: drifting more than 0.25 kg/wk either way → nudge back 100/150
 * Holds when there's too little data, when logged intake is well off target (the issue is
 * sticking to the plan, not the target), or when a cut would go below the safe minimum.
 */
export function decideAdjustment(input: AdjustmentInput): AdjustmentDecision {
  const planned = input.goal === "lose" ? -input.weeklyRateKg : input.goal === "gain" ? input.weeklyRateKg : 0;
  const hold = (reason: AdjustmentReason, observed: number | null): AdjustmentDecision => ({
    deltaKcal: 0,
    reason,
    observedKgPerWeek: observed === null ? null : r2(observed),
    plannedKgPerWeek: r2(planned),
    newTarget: input.calorieTarget,
  });

  const since = input.weighIns.filter((w) => w.date >= input.planStart && w.date <= input.today);
  const planDays = Math.round((Date.parse(input.today) - Date.parse(input.planStart)) / 86_400_000);
  const recent = since.filter((w) => w.date > addDays(input.today, -28));
  const trend = planDays >= MIN_PLAN_DAYS && recent.length >= MIN_WEIGH_INS ? linearTrend(since, input.today) : null;
  if (!trend) return hold("not_enough_data", null);
  const observed = trend.kgPerWeek;

  if (input.avgIntakeKcal !== null) {
    if (input.goal !== "gain" && input.avgIntakeKcal > input.calorieTarget + 150) return hold("intake_above_target", observed);
    if (input.goal === "gain" && input.avgIntakeKcal < input.calorieTarget - 150) return hold("intake_below_target", observed);
  }

  const gap = observed - planned; // positive = heavier than the plan intends
  const latest = since.at(-1)!.weightKg;
  let delta = 0;
  let reason: AdjustmentReason = "on_track";

  if (input.goal === "lose") {
    if (gap > 0.15) [delta, reason] = [gap >= 0.3 ? -150 : -100, "losing_too_slowly"];
    else if (gap < -0.25 || -observed > latest * 0.01) [delta, reason] = [gap <= -0.4 ? 150 : 100, "losing_too_fast"];
  } else if (input.goal === "gain") {
    if (gap < -0.1) [delta, reason] = [gap <= -0.25 ? 150 : 100, "gaining_too_slowly"];
    else if (gap > 0.2) [delta, reason] = [gap >= 0.35 ? -150 : -100, "gaining_too_fast"];
  } else {
    if (observed < -0.25) [delta, reason] = [observed <= -0.4 ? 150 : 100, "drifting_down"];
    else if (observed > 0.25) [delta, reason] = [observed >= 0.4 ? -150 : -100, "drifting_up"];
  }

  if (delta < 0) {
    const floor = SAFE_MIN_CALORIES[input.sex];
    const room = input.calorieTarget - floor;
    if (room < 100) return hold("at_safe_minimum", observed);
    if (room < -delta) delta = -100;
  }

  return {
    deltaKcal: delta as AdjustmentDecision["deltaKcal"],
    reason,
    observedKgPerWeek: r2(observed),
    plannedKgPerWeek: r2(planned),
    newTarget: input.calorieTarget + delta,
  };
}

/** A new check is due when the last one is at least a week old. */
export function checkIsDue(lastCheck: string | null, today: string): boolean {
  return lastCheck === null || lastCheck <= addDays(today, -CHECK_EVERY_DAYS);
}
