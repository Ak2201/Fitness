import { describe, expect, it } from "vitest";
import { archiveExerciseSchema, customExerciseEditSchema, customExerciseSlugSchema } from "./exercises";
import { customExerciseSchema } from "./workout";

const base = {
  slug: "custom-0a1b2c3d4e",
  name: "Landmine Press",
  primaryMuscle: "shoulders",
  secondaryMuscles: ["triceps", "chest"],
  equipment: "barbell",
  mechanic: "compound",
  trackingType: "weight_reps",
};

describe("customExerciseSlugSchema", () => {
  it("accepts only custom slugs, never library ones", () => {
    expect(customExerciseSlugSchema.safeParse("custom-0a1b2c3d4e").success).toBe(true);
    expect(customExerciseSlugSchema.safeParse("barbell-bench-press").success).toBe(false);
    expect(customExerciseSlugSchema.safeParse("custom-").success).toBe(false);
    expect(customExerciseSlugSchema.safeParse("custom-ABC").success).toBe(false);
  });
});

describe("customExerciseEditSchema", () => {
  it("parses a full edit and trims the name", () => {
    const r = customExerciseEditSchema.parse({ ...base, name: "  Landmine Press  " });
    expect(r).toMatchObject({ name: "Landmine Press", secondaryMuscles: ["triceps", "chest"] });
  });

  it("defaults secondary muscles to none and removes duplicates", () => {
    const noSecondary: Partial<typeof base> = { ...base };
    delete noSecondary.secondaryMuscles;
    expect(customExerciseEditSchema.parse(noSecondary).secondaryMuscles).toEqual([]);
    expect(customExerciseEditSchema.parse({ ...base, secondaryMuscles: ["chest", "chest"] }).secondaryMuscles).toEqual(["chest"]);
  });

  it("refuses the main muscle as a secondary muscle", () => {
    const r = customExerciseEditSchema.safeParse({ ...base, secondaryMuscles: ["shoulders"] });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["secondaryMuscles"]);
  });

  it("refuses unknown muscles, equipment and tracking types, and library slugs", () => {
    expect(customExerciseEditSchema.safeParse({ ...base, primaryMuscle: "neck" }).success).toBe(false);
    expect(customExerciseEditSchema.safeParse({ ...base, secondaryMuscles: ["wings"] }).success).toBe(false);
    expect(customExerciseEditSchema.safeParse({ ...base, equipment: "spaceship" }).success).toBe(false);
    expect(customExerciseEditSchema.safeParse({ ...base, trackingType: "vibes" }).success).toBe(false);
    expect(customExerciseEditSchema.safeParse({ ...base, slug: "push-up" }).success).toBe(false);
    expect(customExerciseEditSchema.safeParse({ ...base, name: "x" }).success).toBe(false);
  });

  it("caps secondary muscles at six", () => {
    const many = ["chest", "back", "lats", "triceps", "biceps", "abs", "traps"];
    expect(customExerciseEditSchema.safeParse({ ...base, secondaryMuscles: many }).success).toBe(false);
  });
});

describe("customExerciseSchema (create)", () => {
  it("accepts secondary muscles too, and refuses the main one among them", () => {
    const create: Partial<typeof base> = { ...base };
    delete create.slug;
    expect(customExerciseSchema.parse(create).secondaryMuscles).toEqual(["triceps", "chest"]);
    expect(customExerciseSchema.safeParse({ ...create, secondaryMuscles: ["shoulders"] }).success).toBe(false);
  });
});

describe("archiveExerciseSchema", () => {
  it("needs a custom slug and a boolean", () => {
    expect(archiveExerciseSchema.parse({ slug: "custom-0a1b2c3d4e", archived: true })).toEqual({ slug: "custom-0a1b2c3d4e", archived: true });
    expect(archiveExerciseSchema.safeParse({ slug: "push-up", archived: true }).success).toBe(false);
    expect(archiveExerciseSchema.safeParse({ slug: "custom-0a1b2c3d4e", archived: "yes" }).success).toBe(false);
  });
});
