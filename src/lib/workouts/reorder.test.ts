import { describe, expect, it } from "vitest";
import { dropIndex, isSameSet, moveItem } from "./reorder";

describe("moveItem", () => {
  it("moves down and up, clamping the target", () => {
    expect(moveItem(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(["a", "b", "c", "d"], 3, 1)).toEqual(["a", "d", "b", "c"]);
    expect(moveItem(["a", "b", "c"], 1, 99)).toEqual(["a", "c", "b"]);
    expect(moveItem(["a", "b", "c"], 1, -5)).toEqual(["b", "a", "c"]);
  });
  it("ignores a bad source index and never mutates the input", () => {
    const list = ["a", "b"];
    expect(moveItem(list, 5, 0)).toEqual(["a", "b"]);
    moveItem(list, 0, 1);
    expect(list).toEqual(["a", "b"]);
  });
});

describe("dropIndex", () => {
  const rects = [0, 50, 100, 150].map((top) => ({ top, height: 50 }));
  it("stays put for small moves", () => {
    expect(dropIndex(rects, 1, 10)).toBe(1);
    expect(dropIndex(rects, 1, -20)).toBe(1);
  });
  it("passes an item once the centre crosses its middle", () => {
    expect(dropIndex(rects, 0, 51)).toBe(1);
    expect(dropIndex(rects, 0, 140)).toBe(2);
    expect(dropIndex(rects, 0, 160)).toBe(3);
    expect(dropIndex(rects, 3, -60)).toBe(2);
    expect(dropIndex(rects, 3, -500)).toBe(0);
  });
  it("works with items of different heights", () => {
    const mixed = [
      { top: 0, height: 200 },
      { top: 200, height: 40 },
    ];
    expect(dropIndex(mixed, 1, -90)).toBe(1); // centre 130 is still below the tall card's middle (100)
    expect(dropIndex(mixed, 1, -130)).toBe(0);
  });
});

describe("isSameSet", () => {
  it("accepts a permutation only", () => {
    expect(isSameSet(["a", "b", "c"], ["c", "a", "b"])).toBe(true);
    expect(isSameSet(["a", "b"], ["a", "a"])).toBe(false);
    expect(isSameSet(["a", "b"], ["a", "b", "c"])).toBe(false);
    expect(isSameSet(["a", "b"], ["a", "x"])).toBe(false);
  });
});
