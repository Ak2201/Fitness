import { describe, expect, it } from "vitest";
import { allowedForLevel, EQUIPMENT, EXERCISES, LEVELS, MUSCLES, PATTERNS, PROGRAM_EXERCISES, type Level, type Pattern } from "./library";
import { selectSessionExercises } from "./selectExercises";
import { SESSION_TEMPLATES, type SessionType } from "./templates";

/** The library as first deployed: these slugs are stored in users' history and must never change. */
const ORIGINAL_SLUGS = ["barbell-back-squat", "goblet-squat", "leg-press", "hack-squat", "smith-machine-squat", "front-squat", "romanian-deadlift", "conventional-deadlift", "dumbbell-romanian-deadlift", "trap-bar-deadlift", "cable-pull-through", "kettlebell-swing", "good-morning", "bulgarian-split-squat", "dumbbell-walking-lunge", "reverse-lunge", "step-up", "barbell-lunge", "barbell-bench-press", "dumbbell-bench-press", "incline-dumbbell-press", "incline-barbell-bench-press", "machine-chest-press", "push-up", "weighted-dip", "seated-dumbbell-shoulder-press", "overhead-press", "machine-shoulder-press", "arnold-press", "push-press", "one-arm-dumbbell-row", "barbell-row", "seated-cable-row", "chest-supported-row", "t-bar-row", "inverted-row", "pendlay-row", "lat-pulldown", "pull-up", "close-grip-lat-pulldown", "assisted-pull-up", "chin-up", "weighted-pull-up", "leg-extension", "single-leg-extension", "sissy-squat", "lying-leg-curl", "seated-leg-curl", "nordic-curl", "standing-calf-raise", "seated-calf-raise", "leg-press-calf-raise", "barbell-hip-thrust", "glute-bridge", "hip-abduction-machine", "cable-kickback", "cable-fly", "pec-deck", "dumbbell-fly", "dumbbell-lateral-raise", "cable-lateral-raise", "machine-lateral-raise", "face-pull", "reverse-pec-deck", "bent-over-rear-delt-raise", "dumbbell-curl", "barbell-curl", "hammer-curl", "cable-curl", "preacher-curl", "incline-dumbbell-curl", "cable-triceps-pushdown", "overhead-cable-extension", "dumbbell-overhead-extension", "bench-dip", "skull-crusher", "close-grip-bench-press", "plank", "dead-bug", "cable-crunch", "hanging-knee-raise", "pallof-press", "ab-wheel-rollout", "side-plank", "farmers-carry", "treadmill-run", "outdoor-run", "stationary-bike", "rowing-machine", "jump-rope"];

describe("exercise library", () => {
  it("has a broad library (about 220 exercises)", () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(200);
  });

  it("keeps every original slug, in its original order (history, routines and the generator depend on them)", () => {
    expect(EXERCISES.slice(0, ORIGINAL_SLUGS.length).map((e) => e.slug)).toEqual(ORIGINAL_SLUGS);
  });

  it("keeps the program generator on the original exercises, so programs don't change as the library grows", () => {
    expect(PROGRAM_EXERCISES.map((e) => e.slug)).toEqual(ORIGINAL_SLUGS);
    for (const type of Object.keys(SESSION_TEMPLATES) as SessionType[])
      for (const level of LEVELS)
        for (const variant of [0, 1] as const) {
          const picked = selectSessionExercises(type, variant, SESSION_TEMPLATES[type].length, level);
          for (const e of picked) expect(ORIGINAL_SLUGS, `${type} ${level} ${variant}`).toContain(e.slug);
        }
  });

  it("covers every muscle and every piece of equipment", () => {
    for (const m of MUSCLES) expect(EXERCISES.some((e) => e.primaryMuscle === m), m).toBe(true);
    for (const q of EQUIPMENT) expect(EXERCISES.some((e) => e.equipment === q), q).toBe(true);
  });

  it("uses tracking types that fit the exercise", () => {
    for (const e of EXERCISES) {
      if (e.trackingType === "assisted_bodyweight") expect(e.equipment, e.slug).toBe("machine");
      if (e.trackingType === "weighted_bodyweight") expect(e.equipment, e.slug).toBe("bodyweight");
      if (e.trackingType === "distance_duration") expect(e.pattern, e.slug).toBe("cardio");
      if (e.trackingType === "weight_distance") expect(e.pattern, e.slug).toBe("carry");
      if (e.pattern === "cardio") expect(e.primaryMuscle, e.slug).toBe("cardio");
      if (e.pattern === "mobility") expect(e.trackingType, e.slug).toBe("duration");
    }
  });

  it("never lists a secondary muscle twice", () => {
    for (const e of EXERCISES) expect(new Set(e.secondaryMuscles).size, e.slug).toBe(e.secondaryMuscles.length);
  });

  it("has unique slugs and names", () => {
    expect(new Set(EXERCISES.map((e) => e.slug)).size).toBe(EXERCISES.length);
    expect(new Set(EXERCISES.map((e) => e.name.toLowerCase())).size).toBe(EXERCISES.length);
  });

  it("covers every movement pattern", () => {
    for (const p of PATTERNS) expect(EXERCISES.some((e) => e.pattern === p), p).toBe(true);
  });

  it("never lists the primary muscle as a secondary muscle", () => {
    for (const e of EXERCISES) expect(e.secondaryMuscles, e.slug).not.toContain(e.primaryMuscle);
  });

  // The generator must never run out of candidates: for each level, every pattern needs at least as many
  // exercises as the most times it appears in one session (so no exercise repeats within a session).
  it.each(LEVELS)("has enough %s exercises to fill every template without repeats", (level: Level) => {
    for (const [type, slots] of Object.entries(SESSION_TEMPLATES)) {
      const demand = new Map<Pattern, number>();
      for (const p of slots) demand.set(p, (demand.get(p) ?? 0) + 1);
      for (const [pattern, needed] of demand) {
        const available = PROGRAM_EXERCISES.filter((e) => e.pattern === pattern && allowedForLevel(e, level)).length;
        expect(available, `${type}/${pattern} for ${level}`).toBeGreaterThanOrEqual(needed);
      }
    }
  });

  it("gives beginners at least two options for the main compound patterns (A/B variety)", () => {
    for (const p of ["squat", "hinge", "horizontal_push", "vertical_push", "horizontal_pull", "vertical_pull"] as const) {
      const n = PROGRAM_EXERCISES.filter((e) => e.pattern === p && e.level === "beginner").length;
      expect(n, p).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("allowedForLevel", () => {
  const advancedLift = EXERCISES.find((e) => e.level === "advanced")!;
  const beginnerLift = EXERCISES.find((e) => e.level === "beginner")!;
  it("beginners only get beginner exercises", () => {
    expect(allowedForLevel(beginnerLift, "beginner")).toBe(true);
    expect(allowedForLevel(advancedLift, "beginner")).toBe(false);
  });
  it("advanced lifters can get anything", () => {
    expect(allowedForLevel(beginnerLift, "advanced")).toBe(true);
    expect(allowedForLevel(advancedLift, "advanced")).toBe(true);
  });
});
