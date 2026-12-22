import { describe, expect, it } from "vitest";
import { customFromRow, customSlug, patternForMuscle, planCustomExerciseUpdate } from "./custom";

const edit = {
  slug: "custom-0a1b2c3d4e",
  name: "Landmine Press",
  primaryMuscle: "shoulders" as const,
  secondaryMuscles: ["triceps" as const],
  equipment: "barbell" as const,
  mechanic: "compound" as const,
  trackingType: "weight_reps" as const,
};

describe("customSlug", () => {
  it("is custom- plus ten hex characters", () => {
    expect(customSlug(() => 0.5)).toBe("custom-8888888888");
    expect(customSlug()).toMatch(/^custom-[0-9a-f]{10}$/);
  });
});

describe("patternForMuscle", () => {
  it("maps muscles to a pattern for the weight step", () => {
    expect(patternForMuscle("shoulders", "compound")).toBe("vertical_push");
    expect(patternForMuscle("shoulders", "isolation")).toBe("lateral_delt");
    expect(patternForMuscle("traps", "compound")).toBe("horizontal_push");
  });
});

describe("planCustomExerciseUpdate", () => {
  it("builds the row, recomputing the pattern from muscle and mechanic", () => {
    const r = planCustomExerciseUpdate(edit, { trackingType: "weight_reps" }, { loggedSets: 12, routineUses: 1 });
    expect(r).toEqual({
      ok: true,
      row: {
        name: "Landmine Press",
        primary_muscle: "shoulders",
        secondary_muscles: ["triceps"],
        equipment: "barbell",
        mechanic: "compound",
        pattern: "vertical_push",
        tracking_type: "weight_reps",
      },
    });
  });

  it("lets the tracking type change while nothing uses the exercise yet", () => {
    const r = planCustomExerciseUpdate({ ...edit, trackingType: "duration" }, { trackingType: "weight_reps" }, { loggedSets: 0, routineUses: 0 });
    expect(r).toMatchObject({ ok: true, row: { tracking_type: "duration" } });
  });

  it("refuses to change the tracking type once sets are logged, so history keeps its meaning", () => {
    const r = planCustomExerciseUpdate({ ...edit, trackingType: "duration" }, { trackingType: "weight_reps" }, { loggedSets: 1, routineUses: 0 });
    expect(r).toMatchObject({ ok: false, field: "trackingType" });
  });

  it("refuses to change the tracking type while a routine uses it", () => {
    const r = planCustomExerciseUpdate({ ...edit, trackingType: "duration" }, { trackingType: "weight_reps" }, { loggedSets: 0, routineUses: 2 });
    expect(r).toMatchObject({ ok: false, field: "trackingType" });
  });
});

describe("customFromRow", () => {
  it("maps a row and flags archived ones", () => {
    expect(
      customFromRow({
        slug: "custom-0a1b2c3d4e",
        name: "Sled Push",
        primary_muscle: "quads",
        secondary_muscles: ["glutes", "quads", "wings"],
        equipment: "machine",
        mechanic: "compound",
        tracking_type: "weight_distance",
        archived_at: "2026-12-20T10:00:00Z",
      }),
    ).toEqual({
      slug: "custom-0a1b2c3d4e",
      name: "Sled Push",
      primaryMuscle: "quads",
      secondaryMuscles: ["glutes"],
      equipment: "machine",
      mechanic: "compound",
      trackingType: "weight_distance",
      archived: true,
    });
  });

  it("falls back to safe values for unknown data", () => {
    const r = customFromRow({ slug: "custom-x1", name: "Odd", primary_muscle: "neck", secondary_muscles: null, equipment: "rope", mechanic: "?", tracking_type: "?" });
    expect(r).toMatchObject({ primaryMuscle: "chest", secondaryMuscles: [], equipment: "bodyweight", mechanic: "isolation", trackingType: "weight_reps", archived: false });
  });
});
