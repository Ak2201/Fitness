import type { Equipment } from "./library";

/**
 * Progressive overload ("double progression" at the rep level): every session asks for a little
 * more than last time. Reps go up first, one per set, until every set reaches the top of the rep
 * range; then the weight goes up and reps drop back to the bottom. An all-out set that fell short
 * repeats the target; three sessions in a row without hitting the target drop the weight ~10%.
 */

export interface PastSet {
  weightKg: number;
  reps: number;
  rpe: number | null;
  /** The target this set was given when it was logged (null for older logs). */
  targetReps: number | null;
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
}

export type OverloadReason = "first_time" | "add_reps" | "add_weight" | "repeat_hard" | "reset_after_stall" | "deload";

export interface SetTarget {
  setNumber: number;
  /** Null the first time: the lifter picks a starting weight. */
  weightKg: number | null;
  reps: number;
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

/** The smallest weight change you can actually load on this equipment (0 for bodyweight). */
export function loadStep(equipment: Equipment): number {
  return STEP[equipment];
}

const EPS = 1e-9;
const roundKg = (n: number) => Math.round(n * 100) / 100;
const floorTo = (n: number, step: number) => (step > 0 ? roundKg(Math.floor(n / step + EPS) * step) : roundKg(n));

/** Next loadable weight above `current`: at least one step heavier, rounded up to the step grid. */
export function nextLoad(current: number, incrementKg: number, step: number): number {
  if (step <= 0) return roundKg(current + incrementKg);
  const inc = Math.max(incrementKg, step);
  const next = roundKg(Math.ceil((current + inc) / step - EPS) * step);
  return next > current ? next : roundKg(next + step);
}

const total = (sets: readonly PastSet[]) => sets.reduce((a, s) => a + s.reps, 0);
const topWeight = (sets: readonly PastSet[]) => Math.max(...sets.map((s) => s.weightKg));
const kg = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(n * 10 === Math.round(n * 10) ? 1 : 2)} kg`;

/** Did this session reach its stored targets? Falls back to "beat the previous session" for older logs. */
function missedTarget(session: PastSession, previous: PastSession | undefined): boolean {
  const withTargets = session.sets.filter((s) => s.targetReps !== null);
  if (withTargets.length === session.sets.length && withTargets.length > 0) {
    return total(session.sets) < withTargets.reduce((a, s) => a + (s.targetReps ?? 0), 0);
  }
  if (!previous) return false;
  const w = topWeight(session.sets);
  if (w !== topWeight(previous.sets)) return false;
  return total(session.sets) <= total(previous.sets);
}

function countStalled(history: readonly PastSession[]): number {
  let n = 0;
  for (let i = 0; i < history.length; i++) {
    if (!missedTarget(history[i], history[i + 1])) break;
    n++;
  }
  return n;
}

function uniform(sets: number, weightKg: number | null, reps: number): SetTarget[] {
  return Array.from({ length: sets }, (_, i) => ({ setNumber: i + 1, weightKg, reps }));
}

function applyDeload(plan: OverloadPlan, input: OverloadInput, step: number): OverloadPlan {
  const d = input.deload;
  if (!d) return plan;
  const n = Math.max(1, Math.round(input.sets * d.setsFactor));
  const sets = plan.sets.slice(0, n).map((s) => ({ ...s, weightKg: s.weightKg === null ? null : floorTo(s.weightKg * d.loadFactor, step) }));
  const w = sets[0]?.weightKg;
  return {
    ...plan,
    reason: plan.reason === "first_time" ? "first_time" : "deload",
    sets,
    explanation:
      plan.reason === "first_time"
        ? plan.explanation
        : `Deload week: lighter (${w === null || w === undefined ? "easy" : kg(w)}, ${n} ${n === 1 ? "set" : "sets"}) so you recover and come back stronger.`,
  };
}

export function planOverload(input: OverloadInput): OverloadPlan {
  const step = loadStep(input.equipment);
  const history = input.history.filter((h) => !h.isDeload && h.sets.length > 0);
  const last = history[0];

  if (!last) {
    return applyDeload(
      {
        reason: "first_time",
        sets: uniform(input.sets, null, input.repMax),
        explanation: `First time: pick a weight you could lift about ${input.repMax + 2} times, and stop at ${input.repMax}.`,
        stalledSessions: 0,
      },
      input,
      step,
    );
  }

  const w = topWeight(last.sets);
  const stalled = countStalled(history);
  const bodyweight = step === 0 && w === 0;

  let plan: OverloadPlan;
  if (stalled >= STALL_SESSIONS && !bodyweight) {
    const reset = floorTo(w * STALL_RESET_FACTOR, step);
    plan = {
      reason: "reset_after_stall",
      sets: uniform(input.sets, reset, input.repMin),
      explanation: `Missed the target ${stalled} sessions in a row: dropping to ${kg(reset)} × ${input.repMin} to build back up past ${kg(w)}.`,
      stalledSessions: stalled,
    };
  } else if (!bodyweight && last.sets.length >= input.sets && last.sets.every((s) => s.reps >= input.repMax)) {
    const next = nextLoad(w, input.incrementKg, step);
    plan = {
      reason: "add_weight",
      sets: uniform(input.sets, next, input.repMin),
      explanation: `↑ +${kg(roundKg(next - w))}: every set reached ${input.repMax} reps, so the weight goes up and reps start again at ${input.repMin}.`,
      stalledSessions: stalled,
    };
  } else {
    const hard = last.sets.some((s) => s.rpe !== null && s.rpe >= 10 && s.reps < (s.targetReps ?? input.repMin));
    const cap = bodyweight ? Infinity : input.repMax;
    const targets: number[] = [];
    for (let i = 0; i < input.sets; i++) {
      const prev = last.sets[i];
      if (!prev) {
        targets.push(targets[i - 1] ?? input.repMin);
      } else if (prev.weightKg < w) {
        targets.push(input.repMin); // a lighter back-off set: start it at the bottom of the range at the top weight
      } else if (hard) {
        targets.push(Math.max(prev.targetReps ?? prev.reps, input.repMin));
      } else {
        targets.push(Math.max(input.repMin, Math.min(cap, prev.reps + 1)));
      }
    }
    const sets = targets.map((reps, i) => ({ setNumber: i + 1, weightKg: w, reps }));
    plan = hard
      ? {
          reason: "repeat_hard",
          sets,
          explanation: `Same target at ${kg(w)}: last time a set was all-out (RPE 10) and came up short. Beat it this time.`,
          stalledSessions: stalled,
        }
      : {
          reason: "add_reps",
          sets,
          explanation: targets.some((t, i) => last.sets[i] && last.sets[i].weightKg === w && t > last.sets[i].reps)
            ? `↑ +1 rep: aim for ${targets.join(", ")} at ${bodyweight ? "bodyweight" : kg(w)} (last time ${last.sets.map((s) => s.reps).join(", ")}).`
            : `Same weight: get all ${input.sets} sets to ${input.repMax} reps at ${kg(w)} and the weight goes up next time (last time ${last.sets.map((s) => s.reps).join(", ")}).`,
          stalledSessions: stalled,
        };
  }
  return applyDeload(plan, input, step);
}
