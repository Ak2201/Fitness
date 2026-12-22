import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { saveRoutineSchema } from "@/lib/validation/routines";
import {
  buildCopiedRoutine,
  generateShareToken,
  guessCustomDetails,
  hashShareToken,
  inferTrackingType,
  isShareToken,
  parseSharedRoutine,
  planSharedCopy,
  resolveMapping,
  sharePath,
  sharedTrackingType,
  type SharedRoutine,
} from "./routineShare";
import { emptyRoutineSet } from "./routines";

describe("share tokens", () => {
  it("is fr_ + 32 random bytes as base64url, with its SHA-256 hex hash", () => {
    const { token, hash } = generateShareToken();
    expect(token).toMatch(/^fr_[A-Za-z0-9_-]{43}$/);
    expect(isShareToken(token)).toBe(true);
    expect(hash).toBe(createHash("sha256").update(token).digest("hex"));
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("encodes the given bytes (base64url, no padding)", () => {
    const { token } = generateShareToken(Buffer.alloc(32, 0xff));
    expect(token).toBe(`fr_${"_".repeat(42)}8`);
  });

  it("makes a different token every time", () => {
    expect(generateShareToken().token).not.toBe(generateShareToken().token);
  });

  it("rejects anything that isn't a share token", () => {
    for (const bad of ["", "fr_short", `fp_${"a".repeat(43)}`, `fr_${"a".repeat(44)}`, `fr_${"a".repeat(42)}=`, `fr_${"a".repeat(42)}/`, null, 42]) expect(isShareToken(bad)).toBe(false);
  });

  it("hashes deterministically and builds the public path", () => {
    expect(hashShareToken("fr_x")).toBe(hashShareToken("fr_x"));
    expect(sharePath("fr_abc")).toBe("/r/fr_abc");
  });
});

const set = (o: Partial<ReturnType<typeof emptyRoutineSet>> = {}) => ({ ...emptyRoutineSet(), ...o });

describe("parseSharedRoutine", () => {
  it("returns null for a missing or revoked link and for malformed data", () => {
    expect(parseSharedRoutine(null)).toBeNull();
    expect(parseSharedRoutine({ name: "" , exercises: [] })).toBeNull();
    expect(parseSharedRoutine({ name: "x", exercises: [{ exerciseSlug: "a" }] })).toBeNull();
  });

  it("shares the structure only: weights and notes are dropped", () => {
    const r = parseSharedRoutine({
      name: "Pull",
      notes: "My secret cues",
      exercises: [
        { exerciseSlug: "barbell-row", exerciseName: "Barbell Row", isCustom: false, supersetGroup: 1, restSeconds: 120, notes: "Felt my back", sets: [{ type: "normal", weightKg: 80, reps: 8 }, { type: "drop", repMin: 10, repMax: 12 }] },
        { exerciseSlug: "farmers-carry", exerciseName: "Farmer's Carry", isCustom: false, supersetGroup: 1, restSeconds: 60, notes: null, sets: [{ type: "normal", weightKg: 30, distanceM: 40 }] },
      ],
    });
    expect(r?.notes).toBeNull();
    expect(r?.exercises.map((e) => e.notes)).toEqual([null, null]);
    expect(r?.exercises[0].sets).toEqual([set({ reps: 8 }), set({ type: "drop", repMin: 10, repMax: 12 })]);
    expect(r?.exercises[1].sets).toEqual([set({ distanceM: 40 })]);
    expect(r?.exercises[0].supersetGroup).toBe(1);
    expect(JSON.stringify(r)).not.toMatch(/secret|Felt|80|"weightKg":30/);
  });

  it("reads the routine, dropping malformed sets and defaulting rest", () => {
    const r = parseSharedRoutine({
      name: "Push",
      notes: "",
      exercises: [
        {
          exerciseSlug: "barbell-bench-press",
          exerciseName: "Barbell Bench Press",
          isCustom: false,
          position: 0,
          supersetGroup: null,
          restSeconds: null,
          notes: null,
          sets: [{ type: "normal", repMin: 8, repMax: 12 }, { type: "nope" }, { type: "warmup" }],
        },
      ],
    });
    expect(r).toEqual({
      name: "Push",
      notes: null,
      exercises: [
        {
          exerciseSlug: "barbell-bench-press",
          exerciseName: "Barbell Bench Press",
          isCustom: false,
          supersetGroup: null,
          restSeconds: 90,
          notes: null,
          sets: [set({ repMin: 8, repMax: 12 }), set({ type: "warmup" })],
        },
      ],
    });
  });
});

describe("tracking type of a shared exercise", () => {
  it("is inferred from the sets of a custom exercise", () => {
    expect(inferTrackingType([set({ durationSeconds: 600, distanceM: 2000 })])).toBe("distance_duration");
    expect(inferTrackingType([set({ weightKg: 40, distanceM: 30 })])).toBe("weight_distance");
    expect(inferTrackingType([set({ durationSeconds: 45 })])).toBe("duration");
    expect(inferTrackingType([set({ weightKg: 60, reps: 8 })])).toBe("weight_reps");
    expect(inferTrackingType([set()])).toBe("weight_reps");
  });

  it("comes from the library for library exercises", () => {
    expect(sharedTrackingType({ exerciseSlug: "plank", isCustom: false, sets: [set()] })).toBe("duration");
    expect(sharedTrackingType({ exerciseSlug: "custom-0123456789", isCustom: true, sets: [set({ durationSeconds: 30 })] })).toBe("duration");
  });

  it("guesses details for a new custom exercise from its name", () => {
    expect(guessCustomDetails("Cable hammer curl", "weight_reps")).toEqual({ primaryMuscle: "biceps", equipment: "cable", mechanic: "isolation" });
    expect(guessCustomDetails("Landmine squat", "weight_reps")).toMatchObject({ primaryMuscle: "quads", mechanic: "compound" });
    expect(guessCustomDetails("Hill sprints", "distance_duration")).toMatchObject({ primaryMuscle: "cardio", equipment: "bodyweight" });
    expect(guessCustomDetails("Zzz", "weight_reps")).toEqual({ primaryMuscle: "chest", equipment: "dumbbell", mechanic: "compound" });
  });
});

const shared = (exercises: Partial<SharedRoutine["exercises"][number]>[]): SharedRoutine => ({
  name: "Shared push",
  notes: "From a friend",
  exercises: exercises.map((e) => ({
    exerciseSlug: "barbell-bench-press",
    exerciseName: "Barbell Bench Press",
    isCustom: false,
    supersetGroup: null,
    restSeconds: 90,
    notes: null,
    sets: [set({ repMin: 8, repMax: 12 })],
    ...e,
  })),
});

describe("copying a shared routine", () => {
  it("keeps library exercises as they are", () => {
    const s = shared([{}, { exerciseSlug: "plank", exerciseName: "Plank", sets: [set({ durationSeconds: 30 })] }]);
    const plan = planSharedCopy(s, []);
    expect(plan.create).toEqual([]);
    const copy = buildCopiedRoutine(s, resolveMapping(plan, []));
    expect(copy.exercises.map((e) => e.exerciseSlug)).toEqual(["barbell-bench-press", "plank"]);
    expect(copy.name).toBe("Shared push");
    expect(copy.notes).toBe("From a friend");
  });

  it("matches the saver's own custom exercise with the same name (ignoring case and spaces)", () => {
    const s = shared([{ exerciseSlug: "custom-owner00001", exerciseName: "Landmine  Press", isCustom: true }]);
    const plan = planSharedCopy(s, [
      { slug: "custom-mine000001", name: "landmine press", trackingType: "duration" },
      { slug: "custom-mine000002", name: "Landmine press", trackingType: "weight_reps" },
    ]);
    expect(plan.create).toEqual([]);
    expect(buildCopiedRoutine(s, resolveMapping(plan, [])).exercises[0].exerciseSlug).toBe("custom-mine000002");
  });

  it("creates one new custom exercise per distinct name, with the inferred tracking type", () => {
    const s = shared([
      { exerciseSlug: "custom-owner00001", exerciseName: "Sled push", isCustom: true, sets: [set({ weightKg: 80, distanceM: 20 })] },
      { exerciseSlug: "custom-owner00002", exerciseName: "Hollow hold", isCustom: true, sets: [set({ durationSeconds: 30 })] },
    ]);
    const plan = planSharedCopy(s, []);
    expect(plan.create.map((c) => [c.name, c.trackingType])).toEqual([
      ["Sled push", "weight_distance"],
      ["Hollow hold", "duration"],
    ]);
    const copy = buildCopiedRoutine(s, resolveMapping(plan, ["custom-new0000001", "custom-new0000002"]));
    expect(copy.exercises.map((e) => e.exerciseSlug)).toEqual(["custom-new0000001", "custom-new0000002"]);
    expect(copy.exercises[0].sets).toEqual([set({ weightKg: 80, distanceM: 20 })]);
  });

  it("never puts one exercise in the copy twice (two owner customs with the same name)", () => {
    const s = shared([
      { exerciseSlug: "custom-owner00001", exerciseName: "Sled push", isCustom: true },
      { exerciseSlug: "custom-owner00002", exerciseName: "sled push", isCustom: true },
      {},
    ]);
    const plan = planSharedCopy(s, []);
    expect(plan.create).toHaveLength(1);
    const copy = buildCopiedRoutine(s, resolveMapping(plan, ["custom-new0000001"]));
    expect(copy.exercises.map((e) => e.exerciseSlug)).toEqual(["custom-new0000001", "barbell-bench-press"]);
    expect(saveRoutineSchema.safeParse(copy).success).toBe(true);
  });

  it("leaves out a custom exercise that couldn't be created", () => {
    const s = shared([{ exerciseSlug: "custom-owner00001", exerciseName: "Sled push", isCustom: true }, {}]);
    const copy = buildCopiedRoutine(s, resolveMapping(planSharedCopy(s, []), []));
    expect(copy.exercises.map((e) => e.exerciseSlug)).toEqual(["barbell-bench-press"]);
  });
});
