import { describe, expect, it } from "vitest";
import { deleteFolderSchema, folderNameSchema, routineSetSchema, saveAsRoutineSchema, saveRoutineSchema } from "./routines";

const EX = { exerciseSlug: "barbell-bench-press", sets: [{ type: "normal", repMin: 8, repMax: 12 }] };

describe("routine validation", () => {
  it("accepts a minimal routine and fills defaults", () => {
    const r = saveRoutineSchema.parse({ name: "  Push day ", exercises: [EX] });
    expect(r).toMatchObject({ id: null, name: "Push day", notes: null, folderId: null });
    expect(r.exercises[0]).toMatchObject({ supersetGroup: null, restSeconds: 90, notes: null });
  });
  it("needs a name and 1–30 unique exercises with 1–20 sets each", () => {
    expect(saveRoutineSchema.safeParse({ name: " ", exercises: [EX] }).success).toBe(false);
    expect(saveRoutineSchema.safeParse({ name: "x", exercises: [] }).success).toBe(false);
    expect(saveRoutineSchema.safeParse({ name: "x", exercises: [EX, EX] }).error?.issues[0].message).toBe("Each exercise can only be in a routine once");
    expect(saveRoutineSchema.safeParse({ name: "x", exercises: [{ ...EX, sets: [] }] }).success).toBe(false);
    expect(saveRoutineSchema.safeParse({ name: "x", exercises: [{ ...EX, sets: Array(21).fill({ type: "normal" }) }] }).success).toBe(false);
    expect(saveRoutineSchema.safeParse({ name: "x", exercises: [{ ...EX, exerciseSlug: "made-up" }] }).success).toBe(false);
    expect(saveRoutineSchema.safeParse({ name: "x", exercises: [{ ...EX, exerciseSlug: "custom-abc123" }] }).success).toBe(true);
  });
  it("checks sets: type, ranges, rest and supersets", () => {
    expect(routineSetSchema.safeParse({ type: "giant" }).success).toBe(false);
    expect(routineSetSchema.safeParse({ type: "normal", repMin: 12, repMax: 8 }).error?.issues[0].message).toBe("The rep range is upside down");
    expect(routineSetSchema.safeParse({ type: "normal", weightKg: -1 }).success).toBe(false);
    expect(routineSetSchema.safeParse({ type: "normal", reps: 8.5 }).success).toBe(false);
    expect(routineSetSchema.parse({})).toEqual({ type: "normal" });
    expect(saveRoutineSchema.safeParse({ name: "x", exercises: [{ ...EX, restSeconds: 601 }] }).success).toBe(false);
    expect(saveRoutineSchema.safeParse({ name: "x", exercises: [{ ...EX, supersetGroup: 16 }] }).success).toBe(false);
  });
  it("folders and save-as-routine", () => {
    expect(folderNameSchema.safeParse({ name: "x".repeat(41) }).success).toBe(false);
    expect(deleteFolderSchema.parse({ id: "11111111-1111-4111-8111-111111111111" }).deleteRoutines).toBe(false);
    expect(saveAsRoutineSchema.parse({ workoutId: "11111111-1111-4111-8111-111111111111", name: "Legs" })).toMatchObject({ folderId: null, keepValues: false });
  });
});
