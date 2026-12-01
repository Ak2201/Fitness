import { DEFAULT_UNITS, displayWeight, formatDuration, formatNumber, KG_PER_LB, weightInputToKg, type Units, type WeightUnit } from "@/lib/units";
import { formatSet, type TrackingType } from "@/lib/workouts/tracking";
import type { Equipment } from "./library";

/**
 * Progressive overload ("double progression" at the rep level): every session asks for a little
 * more than last time. Reps go up first, one per set, until every set reaches the top of the rep
 * range; then the weight goes up and reps drop back to the bottom. An all-out set that fell short
 * repeats the target; three sessions in a row without hitting the target drop the weight ~10%.
 *
 * Other tracking types: reps-only exercises keep adding reps; assisted ones take help away (lower is
 * better); timed holds add 5 seconds; distance work shows last time's numbers to match or beat.
 * Weights are planned on the grid of the user's unit (5 lb steps in lb) and returned in kg.
 */

export interface PastSet {
  /** kg (0 when the type has no weight). For assisted exercises this is the assistance. */
  weightKg: number;
  /** 0 when the type has no reps. */
  reps: number;
  rpe: number | null;
  /** The target this set was given when it was logged (null for older logs). */
  targetReps: number | null;
  durationSeconds?: number | null;
  distanceM?: number | null;
}

export interface PastSession {
  date: string;
  /** Working sets only (no warm-ups), in set order. */
  sets: PastSet[];
  isDeload: boolean;
}

export interface OverloadInput {
  /** Newest first. */
  history: readonly PastSession[];
  sets: number;
  repMin: number;
  repMax: number;
  equipment: Equipment;
  incrementKg: number;
  deload?: { setsFactor: number; loadFactor: number } | null;
  trackingType?: TrackingType;
  units?: Units;
}

export type OverloadReason = "first_time" | "add_reps" | "add_weight" | "repeat_hard" | "reset_after_stall" | "deload" | "add_time" | "match_last";

export interface SetTarget {
  setNumber: number;
  /** Null the first time: the lifter picks a starting weight. Assistance for assisted exercises. */
  weightKg: number | null;
  /** Null for types without reps. */
  reps: number | null;
  durationSeconds?: number | null;
  distanceM?: number | null;
}

export interface OverloadPlan {
  reason: OverloadReason;
  sets: SetTarget[];
  explanation: string;
  /** Consecutive sessions (newest first) that missed their target. */
  stalledSessions: number;
}

export const STALL_SESSIONS = 3;
export const STALL_RESET_FACTOR = 0.9;
/** Timed holds: seconds added per session. */
export const HOLD_STEP_SECONDS = 5;

const STEP: Record<Equipment, number> = {
  barbell: 2.5,
  smith_machine: 2.5,
  trap_bar: 2.5,
  machine: 2.5,
  cable: 2.5,
  dumbbell: 2,
  kettlebell: 4,
  bodyweight: 0,
};
/** Smallest loadable change in pounds (plates, dumbbells and stacks usually go in 5 lb). */
const STEP_LB: Record<Equipment, number> = {
  barbell: 5,
  smith_machine: 5,
  trap_bar: 5,
  machine: 5,
  cable: 5,
  dumbbell: 5,
  kettlebell: 5,
  bodyweight: 0,
};

/** The smallest weight change you can actually load on this equipment (0 for bodyweight). */
export function loadStep(equipment: Equipment, unit: WeightUnit = "kg"): number {
  return unit === "kg" ? STEP[equipment] : STEP_LB[equipment];
}

const EPS = 1e-9;
const roundKg = (n: number) => Math.round(n * 100) / 100;
const floorTo = (n: number, step: number) => (step > 0 ? roundKg(Math.floor(n / step + EPS) * step) : roundKg(n));
const ceilTo = (n: number, step: number) => (step > 0 ? roundKg(Math.ceil(n / step - EPS) * step) : roundKg(n));

/** Next loadable weight above `current`: at least one step heavier, rounded up to the step grid. */
export function nextLoad(current: number, incrementKg: number, step: number): number {
  if (step <= 0) return roundKg(current + incrementKg);
  const inc = Math.max(incrementKg, step);
  const next = roundKg(Math.ceil((current + inc) / step - EPS) * step);
  return next > current ? next : roundKg(next + step);
}

/** Next assistance below `current`: at least one step less help, never below 0. */
export function lessAssistance(current: number, increment: number, step: number): number {
  const inc = Math.max(increment, step, 0.01);
  return Math.max(0, step > 0 ? floorTo(current - inc, step) : roundKg(current - inc));
}

const total = (sets: readonly PastSet[]) => sets.reduce((a, s) => a + s.reps, 0);

function uniform(sets: number, weightKg: number | null, reps: number | null): SetTarget[] {
  return Array.from({ length: sets }, (_, i) => ({ setNumber: i + 1, weightKg, reps }));
}

export function planOverload(input: OverloadInput): OverloadPlan {
  const type = input.trackingType ?? "weight_reps";
  if (type === "duration") return planHold(input);
  if (type === "distance_duration" || type === "weight_distance") return planMatchLast(input, type);
  return planReps(input, type);
}

// ---------------------------------------------------------------------------------------------
// Reps-based types (weight × reps, reps only, added weight, assistance)
// ---------------------------------------------------------------------------------------------

function planReps(input: OverloadInput, type: TrackingType): OverloadPlan {
  const unit = input.units?.weight ?? "kg";
  const assisted = type === "assisted_bodyweight";
  const repsOnly = type === "bodyweight_reps";
  // Weights are planned in the user's unit so steps are loadable (5 lb, 2.5 kg), then stored as kg.
  const toU = (kg: number) => (unit === "kg" ? kg : displayWeight(kg, "lb"));
  const fromU = (u: number) => (unit === "kg" ? u : weightInputToKg(u, "lb"));
  const equipStep = loadStep(input.equipment, unit);
  // Added weight or assistance still moves in plate steps even when the equipment is "bodyweight".
  const step = type === "weighted_bodyweight" || assisted ? equipStep || loadStep("barbell", unit) : equipStep;
  const increment = incrementInUnit(input.incrementKg, input.equipment, type, unit);
  const fmt = (u: number) => `${formatNumber(u)} ${unit}`;

  const history = input.history
    .filter((h) => !h.isDeload && h.sets.length > 0)
    .map((h) => ({ ...h, sets: h.sets.map((s) => ({ ...s, weightKg: repsOnly ? 0 : toU(s.weightKg) })) }));
  const last = history[0];

  // "Top" weight: heaviest load, or least assistance.
  const top = (sets: readonly PastSet[]) => (assisted ? Math.min(...sets.map((s) => s.weightKg)) : Math.max(...sets.map((s) => s.weightKg)));
  const easierThanTop = (w: number, topW: number) => (assisted ? w > topW : w < topW);

  const missedTarget = (session: PastSession, previous: PastSession | undefined): boolean => {
    const withTargets = session.sets.filter((s) => s.targetReps !== null);
    if (withTargets.length === session.sets.length && withTargets.length > 0) {
      return total(session.sets) < withTargets.reduce((a, s) => a + (s.targetReps ?? 0), 0);
    }
    if (!previous) return false;
    if (top(session.sets) !== top(previous.sets)) return false;
    return total(session.sets) <= total(previous.sets);
  };
  const countStalled = () => {
    let n = 0;
    for (let i = 0; i < history.length; i++) {
      if (!missedTarget(history[i], history[i + 1])) break;
      n++;
    }
    return n;
  };

  const finish = (plan: OverloadPlan): OverloadPlan => {
    let p = plan;
    const d = input.deload;
    if (d) {
      const n = Math.max(1, Math.round(input.sets * d.setsFactor));
      const deloaded = (w: number | null) => (w === null ? null : assisted ? ceilTo(w * (2 - d.loadFactor), step) : floorTo(w * d.loadFactor, step));
      const sets = p.sets.slice(0, n).map((s) => ({ ...s, weightKg: deloaded(s.weightKg) }));
      const w = sets[0]?.weightKg;
      const load = repsOnly || w === null || w === undefined ? "easy" : assisted ? `${fmt(w)} assistance` : fmt(w);
      p = {
        ...p,
        reason: p.reason === "first_time" ? "first_time" : "deload",
        sets,
        explanation: p.reason === "first_time" ? p.explanation : `Deload week: lighter (${load}, ${n} ${n === 1 ? "set" : "sets"}) so you recover and come back stronger.`,
      };
    }
    return { ...p, sets: p.sets.map((s) => ({ ...s, weightKg: repsOnly || s.weightKg === null ? (repsOnly ? null : s.weightKg) : fromU(s.weightKg) })) };
  };

  if (!last) {
    const explanation = repsOnly
      ? `First time: do as many good reps as you can, up to about ${input.repMax}.`
      : assisted
        ? `First time: pick the least assistance that still lets you do ${input.repMax} reps.`
        : type === "weighted_bodyweight"
          ? `First time: start with bodyweight (0 added) or a little extra, and stop at ${input.repMax} reps.`
          : `First time: pick a weight you could lift about ${input.repMax + 2} times, and stop at ${input.repMax}.`;
    return finish({ reason: "first_time", sets: uniform(input.sets, null, input.repMax), explanation, stalledSessions: 0 });
  }

  const w = top(last.sets);
  const stalled = countStalled();
  // No weight to change: reps keep going up, even past the range.
  const noLoad = repsOnly || (step === 0 && w === 0) || (assisted && w === 0);

  let plan: OverloadPlan;
  if (stalled >= STALL_SESSIONS && !noLoad && w > 0) {
    const reset = assisted ? ceilTo(w / STALL_RESET_FACTOR, step) : floorTo(w * STALL_RESET_FACTOR, step);
    plan = {
      reason: "reset_after_stall",
      sets: uniform(input.sets, reset, input.repMin),
      explanation: assisted
        ? `Missed the target ${stalled} sessions in a row: going back to ${fmt(reset)} assistance × ${input.repMin} to build back up.`
        : `Missed the target ${stalled} sessions in a row: dropping to ${fmt(reset)} × ${input.repMin} to build back up past ${fmt(w)}.`,
      stalledSessions: stalled,
    };
  } else if (!noLoad && last.sets.length >= input.sets && last.sets.every((s) => s.reps >= input.repMax)) {
    const next = assisted ? lessAssistance(w, increment, step) : nextLoad(w, increment, step);
    plan = {
      reason: "add_weight",
      sets: uniform(input.sets, next, input.repMin),
      explanation: assisted
        ? `↓ −${fmt(roundKg(w - next))} assistance: every set reached ${input.repMax} reps, so you get less help and reps start again at ${input.repMin}.`
        : `↑ +${fmt(roundKg(next - w))}: every set reached ${input.repMax} reps, so the weight goes up and reps start again at ${input.repMin}.`,
      stalledSessions: stalled,
    };
  } else {
    const hard = last.sets.some((s) => s.rpe !== null && s.rpe >= 10 && s.reps < (s.targetReps ?? input.repMin));
    const cap = noLoad ? Infinity : input.repMax;
    const targets: number[] = [];
    for (let i = 0; i < input.sets; i++) {
      const prev = last.sets[i];
      if (!prev) {
        targets.push(targets[i - 1] ?? input.repMin);
      } else if (easierThanTop(prev.weightKg, w)) {
        targets.push(input.repMin); // a lighter back-off set: start it at the bottom of the range at the top weight
      } else if (hard) {
        targets.push(Math.max(prev.targetReps ?? prev.reps, input.repMin));
      } else {
        targets.push(Math.max(input.repMin, Math.min(cap, prev.reps + 1)));
      }
    }
    const sets = targets.map((reps, i) => ({ setNumber: i + 1, weightKg: w, reps }));
    const at = repsOnly || (noLoad && !assisted) ? "bodyweight" : assisted ? (w === 0 ? "no assistance" : `${fmt(w)} assistance`) : fmt(w);
    plan = hard
      ? {
          reason: "repeat_hard",
          sets,
          explanation: `Same target at ${at}: last time a set was all-out (RPE 10) and came up short. Beat it this time.`,
          stalledSessions: stalled,
        }
      : {
          reason: "add_reps",
          sets,
          explanation: targets.some((t, i) => last.sets[i] && last.sets[i].weightKg === w && t > last.sets[i].reps)
            ? `↑ +1 rep: aim for ${targets.join(", ")} at ${at} (last time ${last.sets.map((s) => s.reps).join(", ")}).`
            : `Same ${assisted ? "assistance" : "weight"}: get all ${input.sets} sets to ${input.repMax} reps at ${at} and the ${assisted ? "assistance goes down" : "weight goes up"} next time (last time ${last.sets.map((s) => s.reps).join(", ")}).`,
          stalledSessions: stalled,
        };
  }
  return finish(plan);
}

// ---------------------------------------------------------------------------------------------
// Timed holds: +5 seconds a session
// ---------------------------------------------------------------------------------------------

function planHold(input: OverloadInput): OverloadPlan {
  const history = input.history.filter((h) => !h.isDeload && h.sets.some((s) => (s.durationSeconds ?? 0) > 0));
  const last = history[0];
  const n = input.deload ? Math.max(1, Math.round(input.sets * input.deload.setsFactor)) : input.sets;
  const timed = (secs: (number | null)[]) => secs.map((d, i) => ({ setNumber: i + 1, weightKg: null, reps: null, durationSeconds: d }));
  if (!last) {
    return { reason: "first_time", sets: timed(Array(n).fill(null)), explanation: "First time: hold each set for as long as you keep good form.", stalledSessions: 0 };
  }
  const lastTimes = last.sets.map((s) => s.durationSeconds ?? 0).filter((d) => d > 0);
  const per = (i: number) => lastTimes[i] ?? lastTimes.at(-1)!;
  if (input.deload) {
    const secs = Array.from({ length: n }, (_, i) => Math.max(HOLD_STEP_SECONDS, Math.round((per(i) * input.deload!.loadFactor) / HOLD_STEP_SECONDS) * HOLD_STEP_SECONDS));
    return { reason: "deload", sets: timed(secs), explanation: `Deload week: shorter holds (${secs.map(formatDuration).join(", ")}) so you recover.`, stalledSessions: 0 };
  }
  const secs = Array.from({ length: n }, (_, i) => Math.min(86400, Math.round((per(i) + HOLD_STEP_SECONDS) / HOLD_STEP_SECONDS) * HOLD_STEP_SECONDS));
  return {
    reason: "add_time",
    sets: timed(secs),
    explanation: `↑ +${HOLD_STEP_SECONDS} s: aim for ${secs.map(formatDuration).join(", ")} (last time ${lastTimes.map(formatDuration).join(", ")}).`,
    stalledSessions: 0,
  };
}

// ---------------------------------------------------------------------------------------------
// Distance work: match or beat last time
// ---------------------------------------------------------------------------------------------

function planMatchLast(input: OverloadInput, type: "distance_duration" | "weight_distance"): OverloadPlan {
  const units = input.units ?? DEFAULT_UNITS;
  const history = input.history.filter((h) => !h.isDeload && h.sets.length > 0);
  const last = history[0];
  const n = input.deload ? Math.max(1, Math.round(input.sets * input.deload.setsFactor)) : input.sets;
  if (!last) {
    const sets = Array.from({ length: n }, (_, i) =>
      type === "distance_duration"
        ? { setNumber: i + 1, weightKg: null, reps: null, distanceM: null, durationSeconds: null }
        : { setNumber: i + 1, weightKg: null, reps: null, distanceM: null },
    );
    return { reason: "first_time", sets, explanation: "First time: log what you do, and next time you'll have it to beat.", stalledSessions: 0 };
  }
  const per = (i: number) => last.sets[i] ?? last.sets.at(-1)!;
  const sets = Array.from({ length: n }, (_, i) => {
    const p = per(i);
    return type === "distance_duration"
      ? { setNumber: i + 1, weightKg: null, reps: null, distanceM: p.distanceM ?? null, durationSeconds: p.durationSeconds ?? null }
      : { setNumber: i + 1, weightKg: p.weightKg, reps: null, distanceM: p.distanceM ?? null };
  });
  const lastText = last.sets.map((s) => formatSet(type, s, units)).join(", ");
  return {
    reason: input.deload ? "deload" : "match_last",
    sets,
    explanation: input.deload ? `Deload week: ${n} ${n === 1 ? "set" : "sets"} at an easy effort so you recover.` : `Match or beat last time: ${lastText}.`,
    stalledSessions: 0,
  };
}

/** The weight step the planner will use, in the user's unit (e.g. 2.5 kg → 5 lb). */
export function incrementInUnit(incrementKg: number, equipment: Equipment, type: TrackingType, unit: WeightUnit): number {
  if (unit === "kg") return incrementKg;
  const equipStep = loadStep(equipment, "lb");
  const step = type === "weighted_bodyweight" || type === "assisted_bodyweight" ? equipStep || loadStep("barbell", "lb") : equipStep;
  return step > 0 ? Math.max(step, Math.round(incrementKg / KG_PER_LB / step) * step) : Math.round((incrementKg / KG_PER_LB) * 4) / 4;
}

/** One sentence on how this exercise progresses, for the session preview. */
export function progressionHint(input: { type: TrackingType; sets: number; repMax: number; incrementKg: number; equipment: Equipment; units?: Units }): string {
  const unit = input.units?.weight ?? "kg";
  const inc = `${formatNumber(incrementInUnit(input.incrementKg, input.equipment, input.type, unit))} ${unit}`;
  switch (input.type) {
    case "weight_reps":
      return `When all ${input.sets} sets reach ${input.repMax} reps, add ${inc} next time.`;
    case "weighted_bodyweight":
      return `When all ${input.sets} sets reach ${input.repMax} reps, add ${inc} of extra weight next time.`;
    case "assisted_bodyweight":
      return `When all ${input.sets} sets reach ${input.repMax} reps, take ${inc} of assistance away next time.`;
    case "bodyweight_reps":
      return "Aim for one more rep on each set every session.";
    case "duration":
      return `Hold each set ${HOLD_STEP_SECONDS} seconds longer every session.`;
    default:
      return "Match or beat last time's numbers.";
  }
}
