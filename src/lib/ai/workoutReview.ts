import { z } from "zod";
import type { PastSession } from "@/lib/training/overload";
import { formatVolume, formatWeight, type Units } from "@/lib/units";
import { estimate1RM } from "@/lib/workouts/e1rm";
import { markRecords, RECORD_LABELS, type ExerciseBests, type SetType } from "@/lib/workouts/records";
import { countsVolume, formatSet, isPerformed, setVolumeKg, type SetValues, type TrackingType } from "@/lib/workouts/tracking";

/**
 * "Ask coach about this workout" (Phase 16). Every number in the review is decided here, in code, from the stored
 * rows: sets, volumes, records and the comparison with last time. The model only puts them into words.
 */

export const workoutReviewRequestSchema = z.object({ workoutId: z.uuid("Pick a workout.") });

export interface ReviewSet extends SetValues {
  setType: SetType;
}

export interface ReviewExerciseInput {
  name: string;
  trackingType: TrackingType;
  sets: readonly ReviewSet[];
  /** All-time bests from workouts before this one (records are judged against them). */
  bestsBefore: ExerciseBests | undefined;
  /** The last finished session of this exercise before this workout (working sets), if any. */
  lastTime: PastSession | null;
}

export interface ReviewInput {
  name: string;
  date: string;
  durationSeconds: number | null;
  isDeload: boolean;
  exercises: readonly ReviewExerciseInput[];
  /** Working volume (kg) of the last workout with the same name, if any. */
  previousVolumeKg: number | null;
  units: Units;
}

export interface ReviewExercise {
  name: string;
  sets: string[];
  workingSets: number;
  volume: string | null;
  records: string[];
  lastTime: { date: string; sets: string[] } | null;
  volumeChange: string | null;
  bestEstimated1RmChange: string | null;
}

export interface ReviewData {
  workout: {
    name: string;
    date: string;
    durationMinutes: number | null;
    deloadWeek: boolean;
    workingSets: number;
    totalVolume: string;
    volumeVsLastTime: string | null;
    exercisesWithRecords: number;
  };
  exercises: ReviewExercise[];
}

const TAG: Record<SetType, string> = { warmup: "warm-up: ", normal: "", drop: "drop set: ", failure: "to failure: " };
const signed = (kg: number, units: Units, volume = false) => {
  if (Math.abs(kg) < 0.05) return `±0 ${units.weight}`;
  const text = volume ? formatVolume(Math.abs(kg), units.weight) : formatWeight(Math.abs(kg), units.weight);
  return `${kg > 0 ? "+" : "−"}${text}`;
};

function bestE1RMOf(sets: readonly { weightKg: number | null; reps: number | null }[]): number | null {
  let best: number | null = null;
  for (const s of sets) {
    const e = estimate1RM(s.weightKg ?? 0, s.reps ?? 0);
    if (e !== null && (best === null || e > best)) best = e;
  }
  return best;
}

/** The structured summary sent to the model (numbers already formatted in the user's units). */
export function buildReviewData(input: ReviewInput): ReviewData {
  const { units } = input;
  let totalKg = 0;
  let totalSets = 0;
  let withRecords = 0;

  const exercises = input.exercises.map((ex): ReviewExercise => {
    const type = ex.trackingType;
    const performed = ex.sets.filter((s) => isPerformed(type, s));
    const working = performed.filter((s) => s.setType !== "warmup");
    const volumeKg = working.reduce((t, s) => t + setVolumeKg(type, s), 0);
    totalKg += volumeKg;
    totalSets += working.length;
    const marks = markRecords(
      performed.map((s) => ({ weightKg: s.weightKg, reps: s.reps, durationSeconds: s.durationSeconds, distanceM: s.distanceM, setType: s.setType })),
      ex.bestsBefore,
      type,
    );
    const records = [...new Set(marks.flat())].map((k) => RECORD_LABELS[k]);
    if (records.length) withRecords++;

    const last = ex.lastTime;
    const lastWorking = last ? last.sets.map((s) => ({ weightKg: s.weightKg, reps: s.reps, durationSeconds: s.durationSeconds ?? null, distanceM: s.distanceM ?? null })) : [];
    const lastVolumeKg = lastWorking.reduce((t, s) => t + setVolumeKg(type, s), 0);
    const thisE1 = type === "weight_reps" ? bestE1RMOf(working) : null;
    const lastE1 = type === "weight_reps" ? bestE1RMOf(lastWorking) : null;

    return {
      name: ex.name,
      sets: performed.map((s) => `${TAG[s.setType]}${formatSet(type, s, units)}`),
      workingSets: working.length,
      volume: countsVolume(type) ? formatVolume(volumeKg, units.weight) : null,
      records,
      lastTime: last ? { date: last.date, sets: lastWorking.map((s) => formatSet(type, s, units)) } : null,
      volumeChange: last && countsVolume(type) ? signed(volumeKg - lastVolumeKg, units, true) : null,
      bestEstimated1RmChange: thisE1 !== null && lastE1 !== null ? signed(thisE1 - lastE1, units) : null,
    };
  });

  return {
    workout: {
      name: input.name,
      date: input.date,
      durationMinutes: input.durationSeconds && input.durationSeconds > 0 && input.durationSeconds < 86_400 ? Math.round(input.durationSeconds / 60) : null,
      deloadWeek: input.isDeload,
      workingSets: totalSets,
      totalVolume: formatVolume(totalKg, units.weight),
      volumeVsLastTime: input.previousVolumeKg === null ? null : signed(totalKg - input.previousVolumeKg, units, true),
      exercisesWithRecords: withRecords,
    },
    exercises: exercises.filter((e) => e.sets.length > 0),
  };
}

/**
 * The user message: the data block, then the request. Exercise and workout names are user text, so the block is JSON
 * with "<" escaped: nothing inside it can close the tag or read as instructions.
 */
export function workoutReviewMessage(data: ReviewData): string {
  const json = JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
  return `<user_data>\n${json}\n</user_data>\n\nReview this workout for me.`;
}

/** Longest review shown (the prompt asks for far less). */
export const MAX_REVIEW_CHARS = 2000;
