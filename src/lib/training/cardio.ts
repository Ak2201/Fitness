import type { Goal } from "@/lib/nutrition";
import type { CARDIO_TYPES } from "@/lib/validation/onboarding";

export type CardioType = (typeof CARDIO_TYPES)[number];
export type Intensity = "light" | "moderate" | "vigorous";

export interface CardioSession {
  dayOfWeek: number;
  type: CardioType;
  minutes: number;
  intensity: Intensity;
  /** True when scheduled on a lifting day (do it after the workout). */
  afterLifting: boolean;
}

export interface CardioPlan {
  sessions: CardioSession[];
  dailySteps: number;
  weeklyMinutes: number;
}

const SESSIONS_PER_WEEK: Record<Goal, number> = { lose: 3, maintain: 2, gain: 2 };
const STEPS: Record<Goal, number> = { lose: 10000, maintain: 8000, gain: 7000 };
const BASE_MINUTES: Record<Goal, number> = { lose: 35, maintain: 30, gain: 20 };
const MAX_HIIT_PER_WEEK = 2;
/** Cardio stacked on a lifting day is kept short and easy so it doesn't hurt recovery. */
const AFTER_LIFTING_MINUTES = 20;
const INTENSITY_RANK: Record<Intensity, number> = { light: 0, moderate: 1, vigorous: 2 };

const INTENSITY: Record<CardioType, Intensity> = {
  walking: "light",
  cycling: "moderate",
  swimming: "moderate",
  rowing: "moderate",
  elliptical: "moderate",
  other: "moderate",
  running: "vigorous",
  hiit: "vigorous",
  badminton: "vigorous",
};

function minutesFor(type: CardioType, goal: Goal): number {
  if (type === "badminton") return 60; // a typical game session
  if (type === "hiit") return 20;
  if (type === "walking" && goal !== "gain") return BASE_MINUTES[goal] + 10;
  return BASE_MINUTES[goal];
}

/** Pick `count` items spread evenly through `list` (keeps original order). */
function spread<T>(list: readonly T[], count: number): T[] {
  if (count <= 0 || list.length === 0) return [];
  if (count >= list.length) return [...list];
  return Array.from({ length: count }, (_, i) => list[Math.floor((i * list.length) / count)]);
}

/**
 * Weekly cardio built from the user's preferred types and goal. Rest days first (recovery day before
 * other rest days); if there aren't enough, the rest go after lifting sessions.
 * Cardio calories are not added to food targets, so burn isn't double-counted.
 */
export function buildCardioPlan(input: {
  goal: Goal;
  cardioTypes: readonly CardioType[];
  liftingDays: readonly number[];
  recoveryDay: number | null;
  /** Days the user chose for a cardio type (e.g. badminton on Sat and Sun). Those are always scheduled. */
  fixedDays?: Partial<Record<CardioType, readonly number[]>>;
}): CardioPlan {
  const lifting = new Set(input.liftingDays);
  const fixed: CardioSession[] = [];
  for (const type of input.cardioTypes) {
    for (const d of [...new Set(input.fixedDays?.[type] ?? [])].sort((a, b) => a - b)) {
      fixed.push({ dayOfWeek: d, type, minutes: minutesFor(type, input.goal), intensity: INTENSITY[type], afterLifting: lifting.has(d) });
    }
  }
  const autoTypes = input.cardioTypes.filter((t) => !(input.fixedDays?.[t]?.length));
  if (fixed.length > 0 && autoTypes.length === 0) {
    const sessions = fixed.sort((a, b) => a.dayOfWeek - b.dayOfWeek);
    return { sessions, dailySteps: STEPS[input.goal], weeklyMinutes: sessions.reduce((t, s) => t + s.minutes, 0) };
  }
  const usedDays = new Set(fixed.map((f) => f.dayOfWeek));
  const count = Math.max(0, SESSIONS_PER_WEEK[input.goal] - fixed.length);
  const restDays = [1, 2, 3, 4, 5, 6, 7].filter((d) => !lifting.has(d) && !usedDays.has(d));
  const orderedRest = input.recoveryDay ? [input.recoveryDay, ...restDays.filter((d) => d !== input.recoveryDay)] : restDays;

  const onRest = spread(orderedRest, Math.min(count, orderedRest.length));
  const onLifting = spread(input.liftingDays.filter((d) => !usedDays.has(d)), count - onRest.length);
  const days = [...onRest.map((d) => ({ d, after: false })), ...onLifting.map((d) => ({ d, after: true }))];

  const types: CardioType[] = autoTypes.length ? [...autoTypes] : ["walking"];
  const lightest = [...types].sort((a, b) => INTENSITY_RANK[INTENSITY[a]] - INTENSITY_RANK[INTENSITY[b]])[0];
  const easyAfterLifting: CardioType = INTENSITY[lightest] === "vigorous" ? "walking" : lightest;

  let hiit = 0;
  const sessions = days.map(({ d, after }, i) => {
    if (after) {
      return { dayOfWeek: d, type: easyAfterLifting, minutes: AFTER_LIFTING_MINUTES, intensity: INTENSITY[easyAfterLifting], afterLifting: true };
    }
    let type = types[i % types.length];
    if (type === "hiit") {
      if (hiit >= MAX_HIIT_PER_WEEK) type = types.find((t) => t !== "hiit") ?? "walking";
      else hiit++;
    }
    return { dayOfWeek: d, type, minutes: minutesFor(type, input.goal), intensity: INTENSITY[type], afterLifting: false };
  });

  const all = [...fixed, ...sessions].sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  return {
    sessions: all,
    dailySteps: STEPS[input.goal],
    weeklyMinutes: all.reduce((t, s) => t + s.minutes, 0),
  };
}
