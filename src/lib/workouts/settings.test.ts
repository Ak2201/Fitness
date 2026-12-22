import { describe, expect, it } from "vitest";
import { DEFAULT_WORKOUT_SETTINGS, parseWorkoutSettings, restAfterSet, workoutSettingsInputSchema } from "./settings";

describe("workout settings", () => {
  it("empty, missing or damaged settings become the defaults", () => {
    for (const raw of [null, undefined, {}, [], "x", 5]) expect(parseWorkoutSettings(raw)).toEqual(DEFAULT_WORKOUT_SETTINGS);
    expect(DEFAULT_WORKOUT_SETTINGS).toMatchObject({ defaultRestSeconds: 90, warmupRestSeconds: null, sound: true, showRpe: false, firstDayOfWeek: "mon" });
    expect(DEFAULT_WORKOUT_SETTINGS.plates.kg[0]).toBe(25);
    expect(DEFAULT_WORKOUT_SETTINGS.bars.lb[0]).toBe(45);
    expect(DEFAULT_WORKOUT_SETTINGS.warmupSteps).toHaveLength(4);
    expect(DEFAULT_WORKOUT_SETTINGS).toMatchObject({ restAlertPush: false, keypad: "system", avoidExercises: [] });
    expect(parseWorkoutSettings({ avoidExercises: ["Bad Slug!"] }).avoidExercises).toEqual([]);
  });

  it("keeps good values and replaces only the bad ones", () => {
    const s = parseWorkoutSettings({ defaultRestSeconds: 120, sound: "loud", plates: { kg: [20, 10, -5] }, unknown: 1 });
    expect(s.defaultRestSeconds).toBe(120);
    expect(s.sound).toBe(true);
    expect(s.plates.kg).toEqual(DEFAULT_WORKOUT_SETTINGS.plates.kg);
    expect(s).not.toHaveProperty("unknown");
  });

  it("the save schema rejects bad values instead of replacing them", () => {
    const ok = { ...DEFAULT_WORKOUT_SETTINGS };
    expect(workoutSettingsInputSchema.safeParse(ok).success).toBe(true);
    expect(workoutSettingsInputSchema.safeParse({ ...ok, defaultRestSeconds: 700 }).success).toBe(false);
    expect(workoutSettingsInputSchema.safeParse({ ...ok, warmupSteps: [] }).success).toBe(false);
  });

  it("rest after a set: exercise rest, then default; warm-ups and drop sets follow the settings", () => {
    const s = { defaultRestSeconds: 90, warmupRestSeconds: 45, restAfterDropSet: false };
    expect(restAfterSet("normal", {}, s)).toBe(90);
    expect(restAfterSet("normal", { restSeconds: 150 }, s)).toBe(150);
    expect(restAfterSet("warmup", { restSeconds: 150 }, s)).toBe(45);
    expect(restAfterSet("warmup", { restSeconds: 150, warmupRestSeconds: 30 }, s)).toBe(30);
    expect(restAfterSet("warmup", { restSeconds: 150 }, { ...s, warmupRestSeconds: null })).toBe(150);
    expect(restAfterSet("normal", {}, s, "drop")).toBe(0);
    expect(restAfterSet("normal", {}, { ...s, restAfterDropSet: true }, "drop")).toBe(90);
  });
});
