import type { WorkoutSettings } from "./settings";
import { TRACKING_FIELDS, type SetValues, type TrackingType } from "./tracking";

/**
 * Small rules for the live workout screen that use the workout settings. Shared by the logger, its server actions and
 * tests; no React or database here.
 */

/** Rest for an exercise added during a workout: the default from settings. Runs, rides and rows stay one effort (no rest). */
export function addedExerciseRest(type: TrackingType, settings: Pick<WorkoutSettings, "defaultRestSeconds">): number {
  return type === "distance_duration" ? 0 : settings.defaultRestSeconds;
}

/** A set of a rep-based exercise with 0 reps: ask before logging it (never block or change it). */
export function isZeroRepSet(type: TrackingType, values: Pick<SetValues, "reps">): boolean {
  return Boolean(TRACKING_FIELDS[type].reps) && values.reps === 0;
}

/** Longest time a set may hold (the save schema's limit). */
const MAX_SET_SECONDS = 86_400;

/** Whole seconds on a stopwatch started at `startedAt` (epoch ms) on top of `baseSeconds` already in the field. */
export function stopwatchSeconds(startedAt: number, now: number, baseSeconds: number): number {
  return Math.min(MAX_SET_SECONDS, baseSeconds + Math.max(0, Math.floor((now - startedAt) / 1000)));
}

/** The RPE column shows when the account setting or this device's switch is on, or a set already has an RPE. */
export function showRpeColumn(deviceOn: boolean, settingOn: boolean, anyRpe: boolean): boolean {
  return deviceOn || settingOn || anyRpe;
}

/** Choices for the rest after warm-up sets; null = Off, the same as the normal rest. */
export const WARMUP_REST_CHOICES: readonly (number | null)[] = [null, 15, 30, 45, 60, 75, 90, 120];
