import { describe, expect, it } from "vitest";
import { DEFAULT_WORKOUT_SETTINGS } from "./settings";
import { addedExerciseRest, isZeroRepSet, showRpeColumn, stopwatchSeconds, WARMUP_REST_CHOICES } from "./liveLogger";

describe("live logger rules", () => {
  it("an exercise added during a workout rests for the default from settings (cardio stays one effort, no rest)", () => {
    const s = { ...DEFAULT_WORKOUT_SETTINGS, defaultRestSeconds: 75 };
    expect(addedExerciseRest("weight_reps", s)).toBe(75);
    expect(addedExerciseRest("bodyweight_reps", s)).toBe(75);
    expect(addedExerciseRest("duration", s)).toBe(75);
    expect(addedExerciseRest("distance_duration", s)).toBe(0);
  });

  it("asks before logging 0 reps, only for exercises measured in reps", () => {
    const v = { weightKg: 20, reps: 0, durationSeconds: null, distanceM: null };
    expect(isZeroRepSet("weight_reps", v)).toBe(true);
    expect(isZeroRepSet("assisted_bodyweight", v)).toBe(true);
    expect(isZeroRepSet("weight_reps", { ...v, reps: 1 })).toBe(false);
    expect(isZeroRepSet("duration", { ...v, reps: 0 })).toBe(false);
  });

  it("stopwatch time comes from the start time (right again after the phone was locked)", () => {
    expect(stopwatchSeconds(1_000, 1_000, 0)).toBe(0);
    expect(stopwatchSeconds(1_000, 62_400, 0)).toBe(61);
    expect(stopwatchSeconds(1_000, 11_000, 30)).toBe(40);
    expect(stopwatchSeconds(5_000, 1_000, 30)).toBe(30); // clock went back
    expect(stopwatchSeconds(0, 200_000_000, 0)).toBe(86_400); // capped at the 24 h a set allows
  });

  it("RPE column: the account setting, this device's switch, or a set that already has an RPE", () => {
    expect(showRpeColumn(false, false, false)).toBe(false);
    expect(showRpeColumn(true, false, false)).toBe(true);
    expect(showRpeColumn(false, true, false)).toBe(true);
    expect(showRpeColumn(false, false, true)).toBe(true);
  });

  it("warm-up rest choices start with Off (same as the normal rest)", () => {
    expect(WARMUP_REST_CHOICES[0]).toBeNull();
    expect(WARMUP_REST_CHOICES.slice(1).every((s) => typeof s === "number" && s > 0 && s <= 600)).toBe(true);
  });
});
