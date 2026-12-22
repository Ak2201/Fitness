import { describe, expect, it } from "vitest";
import raw from "@/data/exercises.json";
import type { ParsedSet } from "./csvImport";
import { createMatcher, EXERCISE_ALIASES, guessCustomExercise, guessTrackingType, nameSimilarity, normaliseExerciseName, type LibraryExercise } from "./csvImportMatch";
import type { TrackingType } from "./tracking";

/** The real library, only for checking alias targets (it grows; matching tests use a fixed list). */
const REAL: LibraryExercise[] = (raw as { slug: string; name: string; trackingType: string }[]).map((e) => ({
  slug: e.slug,
  name: e.name,
  trackingType: e.trackingType as TrackingType,
}));
const ex = (slug: string, name: string, trackingType: TrackingType = "weight_reps"): LibraryExercise => ({ slug, name, trackingType });
const LIBRARY: LibraryExercise[] = [
  ex("barbell-bench-press", "Barbell Bench Press"),
  ex("dumbbell-lateral-raise", "Dumbbell Lateral Raise"),
  ex("pull-up", "Pull-Up", "bodyweight_reps"),
  ex("plank", "Plank", "duration"),
  ex("barbell-back-squat", "Barbell Back Squat"),
  ex("conventional-deadlift", "Conventional Deadlift"),
  ex("lat-pulldown", "Lat Pulldown"),
  ex("cable-triceps-pushdown", "Cable Triceps Pushdown"),
  ex("outdoor-run", "Outdoor Run", "distance_duration"),
  ex("overhead-press", "Barbell Overhead Press"),
  ex("leg-extension", "Leg Extension"),
  ex("hammer-curl", "Hammer Curl"),
  ex("incline-dumbbell-press", "Incline Dumbbell Press"),
  ex("barbell-row", "Barbell Row"),
];
const m = createMatcher(LIBRARY);

describe("normaliseExerciseName", () => {
  it("moves brackets first, spells out abbreviations and drops plurals and punctuation", () => {
    expect(normaliseExerciseName("Bench Press (Barbell)")).toBe("barbell bench press");
    expect(normaliseExerciseName("DB Lateral Raises")).toBe("dumbbell lateral raise");
    expect(normaliseExerciseName("Pull-Up")).toBe("pull up");
    expect(normaliseExerciseName("Chinups")).toBe("chin up");
    expect(normaliseExerciseName("Farmer's Carry")).toBe("farmer carry");
    expect(normaliseExerciseName("Tricep Pushdown [Cable]")).toBe("cable triceps pushdown");
    expect(normaliseExerciseName("Cable Crunches")).toBe("cable crunch");
    expect(normaliseExerciseName("  ")).toBe("");
  });
});

describe("EXERCISE_ALIASES", () => {
  it("only points at real library exercises, and keys are already normalised", () => {
    const slugs = new Set(REAL.map((e) => e.slug));
    for (const [alias, slug] of Object.entries(EXERCISE_ALIASES)) {
      expect(slugs.has(slug), `${alias} → ${slug}`).toBe(true);
      expect(normaliseExerciseName(alias), alias).toBe(alias);
    }
  });
});

describe("createMatcher", () => {
  it("matches exact names in other apps' word order", () => {
    expect(m.match("Bench Press (Barbell)")).toEqual({ slug: "barbell-bench-press", kind: "exact", confidence: 1 });
    expect(m.match("Lateral Raise (Dumbbell)")).toEqual({ slug: "dumbbell-lateral-raise", kind: "exact", confidence: 1 });
    expect(m.match("pull up")).toMatchObject({ slug: "pull-up", kind: "exact" });
    expect(m.match("Plank")).toMatchObject({ slug: "plank", kind: "exact" });
  });

  it("matches common aliases", () => {
    expect(m.match("Squat (Barbell)")).toMatchObject({ slug: "barbell-back-squat", kind: "alias" });
    expect(m.match("Deadlift (Barbell)")).toMatchObject({ slug: "conventional-deadlift", kind: "alias" });
    expect(m.match("Lat Pulldown (Cable)")).toMatchObject({ slug: "lat-pulldown", kind: "alias" });
    expect(m.match("Triceps Rope Pushdown")).toMatchObject({ slug: "cable-triceps-pushdown", kind: "alias" });
    expect(m.match("Running")).toMatchObject({ slug: "outdoor-run", kind: "alias" });
    expect(m.match("OHP")).toMatchObject({ slug: "overhead-press", kind: "alias" });
    expect(m.match("Leg Extension (Machine)")).toMatchObject({ slug: "leg-extension", kind: "alias" });
  });

  it("suggests close names with a confidence below 1", () => {
    expect(m.match("Dumbell Hammer Curls")).toMatchObject({ slug: "hammer-curl", kind: "alias" });
    const r = m.match("Standing Hammer Curls");
    expect(r).toMatchObject({ slug: "hammer-curl", kind: "fuzzy" });
    expect(r.confidence).toBeGreaterThan(0.55);
    expect(r.confidence).toBeLessThan(1);
    expect(m.match("Incline Dumbbell Bench Press")).toMatchObject({ slug: "incline-dumbbell-press", kind: "fuzzy" });
  });

  it("finds nothing for unrelated names", () => {
    expect(m.match("Zercher Carry Thing")).toMatchObject({ slug: null, kind: "none" });
    expect(m.match("")).toEqual({ slug: null, kind: "none", confidence: 0 });
  });

  it("includes the user's own exercises and ignores aliases to exercises that aren't there", () => {
    const mine = createMatcher([{ slug: "custom-abc", name: "Zercher Carry Thing", trackingType: "weight_distance" }]);
    expect(mine.match("zercher carry things")).toMatchObject({ slug: "custom-abc", kind: "exact" });
    expect(mine.match("Bench Press")).toMatchObject({ kind: "none" });
  });
});

describe("nameSimilarity", () => {
  it("ignores word order and scores identical names 1", () => {
    expect(nameSimilarity("barbell row", "barbell row")).toBe(1);
    expect(nameSimilarity("row barbell", "barbell row")).toBeGreaterThan(0.8);
    expect(nameSimilarity("plank", "barbell row")).toBeLessThan(0.3);
  });
});

const set = (v: Partial<ParsedSet>): ParsedSet => ({ setType: "normal", weightKg: null, reps: null, distanceM: null, durationSeconds: null, rpe: null, ...v });

describe("custom exercise guesses", () => {
  it("guesses how it's measured from the values", () => {
    expect(guessTrackingType([set({ weightKg: 50, reps: 8 })])).toBe("weight_reps");
    expect(guessTrackingType([set({ weightKg: 0, reps: 12 })])).toBe("bodyweight_reps");
    expect(guessTrackingType([set({ weightKg: -20, reps: 8 })])).toBe("assisted_bodyweight");
    expect(guessTrackingType([set({ durationSeconds: 45 })])).toBe("duration");
    expect(guessTrackingType([set({ distanceM: 3000, durationSeconds: 900 })])).toBe("distance_duration");
    expect(guessTrackingType([set({ weightKg: 60, distanceM: 40 })])).toBe("weight_distance");
  });

  it("guesses muscle, equipment and mechanic from the name", () => {
    expect(guessCustomExercise("Zercher Squat (Barbell)", [set({ weightKg: 60, reps: 5 })])).toEqual({
      trackingType: "weight_reps",
      primaryMuscle: "quads",
      equipment: "barbell",
      mechanic: "compound",
    });
    expect(guessCustomExercise("Spider Curl (Dumbbell)", [set({ weightKg: 10, reps: 12 })])).toMatchObject({ primaryMuscle: "biceps", equipment: "dumbbell", mechanic: "isolation" });
    expect(guessCustomExercise("Rope Triceps Extension", [set({ weightKg: 20, reps: 12 })])).toMatchObject({ primaryMuscle: "triceps", equipment: "cable" });
    expect(guessCustomExercise("Elliptical", [set({ durationSeconds: 1200, distanceM: 3000 })])).toMatchObject({ primaryMuscle: "cardio", equipment: "bodyweight" });
  });
});
