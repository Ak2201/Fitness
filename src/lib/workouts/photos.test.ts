import { describe, expect, it } from "vitest";
import { canAddWorkoutPhoto, isWorkoutPhotoPathFor, MAX_WORKOUT_PHOTOS, workoutPhotoFolder, workoutPhotoPath } from "./photos";

const U = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const F = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

describe("workout photo paths", () => {
  it("live in the user's own workouts folder of the photo bucket", () => {
    expect(workoutPhotoFolder(U)).toBe(`${U}/workouts`);
    expect(workoutPhotoPath(U, F)).toBe(`${U}/workouts/${F}.jpg`);
  });
  it("accepts only the user's own <uuid>.jpg under workouts/", () => {
    expect(isWorkoutPhotoPathFor(`${U}/workouts/${F}.jpg`, U)).toBe(true);
    expect(isWorkoutPhotoPathFor(`${OTHER}/workouts/${F}.jpg`, U)).toBe(false);
    expect(isWorkoutPhotoPathFor(`${U}/${F}.jpg`, U)).toBe(false); // a progress photo
    expect(isWorkoutPhotoPathFor(`${U}/workouts/../${F}.jpg`, U)).toBe(false);
    expect(isWorkoutPhotoPathFor(`${U}/workouts/${F}.png`, U)).toBe(false);
    expect(isWorkoutPhotoPathFor(`${U}/workouts/x/${F}.jpg`, U)).toBe(false);
  });
});

describe("photo limit", () => {
  it("allows up to six photos per workout", () => {
    expect(MAX_WORKOUT_PHOTOS).toBe(6);
    expect(canAddWorkoutPhoto(0)).toBe(true);
    expect(canAddWorkoutPhoto(5)).toBe(true);
    expect(canAddWorkoutPhoto(6)).toBe(false);
    expect(canAddWorkoutPhoto(9)).toBe(false);
  });
});
