import { describe, expect, it } from "vitest";
import { fitWithin, groupPhotosByDay } from "./photos";

describe("fitWithin", () => {
  it("shrinks the long side to the limit and keeps the shape", () => {
    expect(fitWithin(3024, 4032)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200 });
  });
  it("never enlarges small photos", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

describe("groupPhotosByDay", () => {
  it("newest day first, poses in front/side/back order", () => {
    const g = groupPhotosByDay([
      { takenOn: "2026-11-01", pose: "back" },
      { takenOn: "2026-12-01", pose: "side" },
      { takenOn: "2026-11-01", pose: "front" },
      { takenOn: "2026-12-01", pose: "front" },
    ]);
    expect(g.map((d) => [d.date, d.photos.map((p) => p.pose)])).toEqual([
      ["2026-12-01", ["front", "side"]],
      ["2026-11-01", ["front", "back"]],
    ]);
  });
});
