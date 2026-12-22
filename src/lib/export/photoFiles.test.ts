import { describe, expect, it } from "vitest";
import { photoExportFiles, photoFolders, storageFilePaths } from "./photoFiles";

const U = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("photoFolders", () => {
  it("covers the workouts and exercises sub-folders first, then the user's own folder", () => {
    expect(photoFolders(U)).toEqual([`${U}/workouts`, `${U}/exercises`, U]);
  });
});

describe("storageFilePaths", () => {
  it("keeps files and skips sub-folder entries (Storage lists those with a null id)", () => {
    const entries = [
      { name: "workouts", id: null },
      { name: "a.jpg", id: "1" },
      { name: "b.jpg", id: "2" },
    ];
    expect(storageFilePaths(U, entries)).toEqual([`${U}/a.jpg`, `${U}/b.jpg`]);
    expect(storageFilePaths(`${U}/workouts`, [{ name: "c.jpg", id: "3" }])).toEqual([`${U}/workouts/c.jpg`]);
    expect(storageFilePaths(U, [{ name: "workouts", id: null }])).toEqual([]);
  });
});

describe("photoExportFiles", () => {
  const urls = new Map([
    ["p1", "https://x.test/p1"],
    ["p2", "https://x.test/p2"],
    ["w1", "https://x.test/w1"],
    ["w2", "https://x.test/w2"],
    ["w3", "https://x.test/w3"],
  ]);
  it("names progress photos date-pose.jpg and workout photos workouts/date-n.jpg, numbering repeats", () => {
    const files = photoExportFiles(
      [
        { taken_on: "2026-11-01", pose: "front", storage_path: "p1" },
        { taken_on: "2026-11-01", pose: "front", storage_path: "p2" },
      ],
      [
        { performed_on: "2026-12-02", storage_path: "w1" },
        { performed_on: "2026-12-02", storage_path: "w2" },
        { performed_on: "2026-12-05", storage_path: "w3" },
      ],
      urls,
    );
    expect(files).toEqual([
      { name: "2026-11-01-front.jpg", url: "https://x.test/p1" },
      { name: "2026-11-01-front-2.jpg", url: "https://x.test/p2" },
      { name: "workouts/2026-12-02-1.jpg", url: "https://x.test/w1" },
      { name: "workouts/2026-12-02-2.jpg", url: "https://x.test/w2" },
      { name: "workouts/2026-12-05-1.jpg", url: "https://x.test/w3" },
    ]);
  });
  it("leaves out files that couldn't be signed and a workout photo with no date uses 'workout'", () => {
    expect(photoExportFiles([{ taken_on: "2026-11-01", pose: "side", storage_path: "missing" }], [{ performed_on: null, storage_path: "w1" }], urls)).toEqual([
      { name: "workouts/workout-1.jpg", url: "https://x.test/w1" },
    ]);
  });
  it("names custom exercise pictures exercises/<slug>.jpg and skips unsigned ones", () => {
    const signed = new Map([["e1", "https://x.test/e1"]]);
    expect(
      photoExportFiles([], [], signed, [
        { slug: "custom-sled-push", image_path: "e1" },
        { slug: "custom-other", image_path: "missing" },
      ]),
    ).toEqual([{ name: "exercises/custom-sled-push.jpg", url: "https://x.test/e1" }]);
  });
});
