import { describe, expect, it } from "vitest";
import { addWorkoutPhotoSchema, workoutPhotoIdSchema } from "./workoutPhotos";

const U = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const W = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const F = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

describe("addWorkoutPhotoSchema", () => {
  it("accepts a workout id, a workouts/ path and sane dimensions", () => {
    expect(addWorkoutPhotoSchema.safeParse({ workoutId: W, path: `${U}/workouts/${F}.jpg`, width: 1200, height: 1600 }).success).toBe(true);
  });
  it("rejects other folders, bad ids and odd sizes", () => {
    expect(addWorkoutPhotoSchema.safeParse({ workoutId: W, path: `${U}/${F}.jpg`, width: 1200, height: 1600 }).success).toBe(false);
    expect(addWorkoutPhotoSchema.safeParse({ workoutId: "x", path: `${U}/workouts/${F}.jpg`, width: 1200, height: 1600 }).success).toBe(false);
    expect(addWorkoutPhotoSchema.safeParse({ workoutId: W, path: `${U}/workouts/${F}.jpg`, width: 0, height: 1600 }).success).toBe(false);
    expect(addWorkoutPhotoSchema.safeParse({ workoutId: W, path: `${U}/workouts/${F}.jpg`, width: 1200, height: 99999 }).success).toBe(false);
    expect(addWorkoutPhotoSchema.safeParse({ workoutId: W, path: `${U}/workouts/${F}.jpg`, width: 1.5, height: 1600 }).success).toBe(false);
  });
});

describe("workoutPhotoIdSchema", () => {
  it("needs a uuid", () => {
    expect(workoutPhotoIdSchema.safeParse({ id: F }).success).toBe(true);
    expect(workoutPhotoIdSchema.safeParse({ id: "1" }).success).toBe(false);
  });
});
