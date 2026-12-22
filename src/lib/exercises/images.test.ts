import { describe, expect, it } from "vitest";
import { exerciseImageFolder, exerciseImagePath, isExerciseImagePathFor, EXERCISE_IMAGE_PATH } from "./images";

const U = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const F = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

describe("exercise image paths", () => {
  it("live in the user's own exercises folder as <uuid>.jpg", () => {
    expect(exerciseImageFolder(U)).toBe(`${U}/exercises`);
    expect(exerciseImagePath(U, F)).toBe(`${U}/exercises/${F}.jpg`);
    expect(EXERCISE_IMAGE_PATH.test(`${U}/exercises/${F}.jpg`)).toBe(true);
  });

  it("accept only the user's own folder, no traversal and only jpg", () => {
    expect(isExerciseImagePathFor(`${U}/exercises/${F}.jpg`, U)).toBe(true);
    expect(isExerciseImagePathFor(`bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/exercises/${F}.jpg`, U)).toBe(false);
    expect(isExerciseImagePathFor(`${U}/workouts/${F}.jpg`, U)).toBe(false);
    expect(isExerciseImagePathFor(`${U}/exercises/../${F}.jpg`, U)).toBe(false);
    expect(isExerciseImagePathFor(`${U}/exercises/${F}.png`, U)).toBe(false);
    expect(isExerciseImagePathFor(`${U}/exercises/${F}.jpg/x`, U)).toBe(false);
  });

  it("matches what the database check allows", () => {
    // exercises.image_path check: '^[0-9a-f-]{36}/exercises/[A-Za-z0-9._-]{1,120}$'
    const db = /^[0-9a-f-]{36}\/exercises\/[A-Za-z0-9._-]{1,120}$/;
    expect(db.test(exerciseImagePath(U, F))).toBe(true);
  });
});
