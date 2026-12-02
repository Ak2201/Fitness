import { bodyWeightDelta, formatBodyWeight, type WeightUnit } from "@/lib/units";
import { addDays, parseISODate, type Goal } from "@/lib/nutrition";
import { linearTrend, type WeighIn } from "./weight";

/**
 * Re-projects the goal date from what actually happens, not just the original plan:
 * - food: average energy balance on logged days (intake − burned) → kg/week at 7,700 kcal per kg
 * - weigh-ins: once there are 8+, the real weight trend gets more and more say (up to 80%)
 * The date is never changed silently: every projection carries its reasons.
 */

export const KCAL_PER_KG = 7700;
export const MIN_LOGGED_DAYS = 3;
export const MIN_WEIGH_INS = 8;
const MAX_TREND_WEIGHT = 0.8;
/** Below this pace (kg/week toward the goal) the goal is treated as not reachable. */
const MIN_RATE = 0.02;
const MAX_DAYS = 3 * 365;

export interface GoalDateInput {
  goal: Goal;
  currentWeightKg: number;
  targetWeightKg: number | null;
  /** The plan's weekly rate (always positive). */
  plannedRateKg: number;
  calorieTarget: number;
  tdee: number;
  originalTargetDate: string | null;
  today: string;
  /** Recent days (e.g. last 14): intake is null when nothing was logged. */
  recentDays: readonly { date: string; intake: number | null; burned: number }[];
  /** Lifting sessions overdue versus the plan. */
  missedSessions: number;
  weighIns: readonly WeighIn[];
}

export type GoalReason =
  | { code: "no_food_logged" }
  | { code: "ate_more"; kcal: number }
  | { code: "ate_less"; kcal: number }
  | { code: "missed_sessions"; count: number }
  | { code: "weight_trend"; kgPerWeek: number };

export interface GoalProjection {
  targetDate: string | null;
  /** kg/week toward the goal (positive = moving the right way). */
  rateKgPerWeek: number;
  basis: "plan" | "energy" | "blend";
  reachable: boolean;
  reached: boolean;
  /** Days later (+) or earlier (−) than the original target date; null if either is unknown. */
  deltaDays: number | null;
  targetWeightKg: number;
  loggedDays: number;
  reasons: GoalReason[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const daysBetween = (a: string, b: string) => Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86_400_000);

export function projectGoalDate(input: GoalDateInput): GoalProjection | null {
  if (input.goal === "maintain" || input.targetWeightKg === null) return null;
  const dir = input.goal === "lose" ? -1 : 1; // weight change direction we want
  const target = input.targetWeightKg;
  const remaining = (target - input.currentWeightKg) * dir; // > 0 still to go

  const logged = input.recentDays.filter((d) => d.intake !== null);
  const reasons: GoalReason[] = [];
  let rate = input.plannedRateKg;
  let basis: GoalProjection["basis"] = "plan";

  if (logged.length >= MIN_LOGGED_DAYS) {
    const avgBalance = logged.reduce((t, d) => t + (d.intake! - d.burned), 0) / logged.length;
    const avgIntake = logged.reduce((t, d) => t + d.intake!, 0) / logged.length;
    rate = ((avgBalance * 7) / KCAL_PER_KG) * dir;
    basis = "energy";
    const diff = Math.round(avgIntake - input.calorieTarget);
    if (diff >= 50) reasons.push({ code: "ate_more", kcal: diff });
    else if (diff <= -50) reasons.push({ code: "ate_less", kcal: -diff });
  } else {
    reasons.push({ code: "no_food_logged" });
  }

  const recentWeighIns = input.weighIns.filter((w) => w.date > addDays(input.today, -28) && w.date <= input.today);
  const trend = recentWeighIns.length >= MIN_WEIGH_INS ? linearTrend(input.weighIns, input.today) : null;
  if (trend) {
    const w = Math.min(MAX_TREND_WEIGHT, (recentWeighIns.length - (MIN_WEIGH_INS - 1)) * 0.1);
    rate = w * trend.kgPerWeek * dir + (1 - w) * rate;
    basis = "blend";
    reasons.push({ code: "weight_trend", kgPerWeek: r2(trend.kgPerWeek) });
  }

  if (input.missedSessions > 0) reasons.push({ code: "missed_sessions", count: input.missedSessions });

  const base = { rateKgPerWeek: r2(rate), basis, targetWeightKg: target, loggedDays: logged.length, reasons };
  if (remaining <= 0) {
    return {
      ...base,
      targetDate: input.today,
      reachable: true,
      reached: true,
      deltaDays: input.originalTargetDate ? daysBetween(input.originalTargetDate, input.today) : null,
    };
  }
  const days = rate >= MIN_RATE ? Math.ceil((remaining / rate) * 7 - 1e-9) : Infinity;
  if (!Number.isFinite(days) || days > MAX_DAYS) {
    return { ...base, targetDate: null, reachable: false, reached: false, deltaDays: null };
  }
  const targetDate = addDays(input.today, days);
  return {
    ...base,
    targetDate,
    reachable: true,
    reached: false,
    deltaDays: input.originalTargetDate ? daysBetween(input.originalTargetDate, targetDate) : null,
  };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function formatGoalDate(iso: string): string {
  const d = parseISODate(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function reasonText(reasons: readonly GoalReason[], loggedDays: number, unit: WeightUnit): string[] {
  const out: string[] = [];
  for (const r of reasons) {
    if (r.code === "ate_more") out.push(`you averaged ${r.kcal} kcal above target over the last ${loggedDays} logged days`);
    if (r.code === "ate_less") out.push(`you averaged ${r.kcal} kcal below target over the last ${loggedDays} logged days`);
    if (r.code === "missed_sessions") out.push(`${r.count} ${r.count === 1 ? "session was" : "sessions were"} missed`);
    if (r.code === "weight_trend") out.push(`your weight trend is ${r.kgPerWeek > 0 ? "+" : ""}${bodyWeightDelta(r.kgPerWeek, unit)} ${unit}/week`);
  }
  return out;
}

const joinReasons = (parts: string[]) =>
  parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;

/** One plain line for Today / Progress, e.g. "Goal date: 23 Mar 2027 → 6 Apr 2027 (+14 days) — you averaged…". */
export function describeGoalChange(p: GoalProjection, original: string | null, unit: WeightUnit = "kg"): string {
  const why = joinReasons(reasonText(p.reasons, p.loggedDays, unit));
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  if (p.reached) return `You've reached ${formatBodyWeight(p.targetWeightKg, unit)}. Time to set a new goal.`;
  if (!p.reachable || !p.targetDate) {
    return `At this pace you won't reach ${formatBodyWeight(p.targetWeightKg, unit)}.${why ? ` ${cap(why)}.` : ""}`;
  }
  if (!original || p.deltaDays === null || Math.abs(p.deltaDays) < 3) {
    return `Goal date: ${formatGoalDate(p.targetDate)}. On pace with your plan.`;
  }
  const sign = p.deltaDays > 0 ? "+" : "−";
  return `Goal date: ${formatGoalDate(original)} → ${formatGoalDate(p.targetDate)} (${sign}${Math.abs(p.deltaDays)} days)${why ? ` — ${why}` : ""}.`;
}
