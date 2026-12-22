import { describe, expect, it } from "vitest";
import { customDemo, customDemoInfo, exerciseImageFolder, exerciseImagePath, isExerciseImagePathFor, EXERCISE_IMAGE_PATH, signablePaths } from "./images";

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

describe("custom exercise pictures for lists (picker, routine editor)", () => {
  const P1 = `${U}/exercises/${F}.jpg`;
  const P2 = `${U}/exercises/dddddddd-dddd-4ddd-8ddd-dddddddddddd.jpg`;
  const rows = [
    { slug: "custom-aaaaaaaaaa", pattern: "squat", image_path: P1 },
    { slug: "custom-bbbbbbbbbb", pattern: null, image_path: null },
    { slug: "custom-cccccccccc", pattern: "core", image_path: P2 },
  ];

  it("signs only well-formed exercise picture paths, each once", () => {
    expect(signablePaths([...rows, { slug: "x", pattern: null, image_path: P1 }, { slug: "y", pattern: null, image_path: "../secret.jpg" }])).toEqual([P1, P2]);
    expect(signablePaths([])).toEqual([]);
  });

  it("maps each custom exercise to its pattern and its signed link (null when it has none or signing failed)", () => {
    const info = customDemoInfo(rows, [
      { path: P1, signedUrl: "https://x.test/1" },
      { path: P2, signedUrl: "" },
    ]);
    expect(info).toEqual({
      "custom-aaaaaaaaaa": { pattern: "squat", imageUrl: "https://x.test/1" },
      "custom-bbbbbbbbbb": { pattern: null, imageUrl: null },
      "custom-cccccccccc": { pattern: "core", imageUrl: null },
    });
  });

  it("still gives patterns when signing failed altogether", () => {
    expect(customDemoInfo(rows, null)["custom-aaaaaaaaaa"]).toEqual({ pattern: "squat", imageUrl: null });
  });
});

describe("customDemo", () => {
  it("takes the row's own tracking type and pattern, then the demo info's pattern and picture", () => {
    const demos = { "custom-a": { pattern: "squat", imageUrl: "https://x.test/a" } };
    expect(customDemo({ slug: "custom-a", tracking_type: "duration", pattern: "core" }, demos)).toEqual({ trackingType: "duration", pattern: "core", imageUrl: "https://x.test/a" });
    expect(customDemo({ slug: "custom-a", tracking_type: "weight_reps" }, demos)).toEqual({ trackingType: "weight_reps", pattern: "squat", imageUrl: "https://x.test/a" });
    expect(customDemo({ slug: "custom-b" }, demos)).toEqual({ trackingType: null, pattern: null, imageUrl: null });
  });
});
