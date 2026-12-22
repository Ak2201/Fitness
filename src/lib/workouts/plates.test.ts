import { describe, expect, it } from "vitest";
import { PLATE_SETS, PLATES_LB, platesPerSide, sortPlates } from "./plates";

describe("platesPerSide", () => {
  it("splits the weight on a 20 kg bar into the fewest plates per side", () => {
    expect(platesPerSide(100)).toEqual({ barKg: 20, perSide: [25, 15], remainderKg: 0 });
    expect(platesPerSide(62.5)).toEqual({ barKg: 20, perSide: [20, 1.25], remainderKg: 0 });
    expect(platesPerSide(142.5)).toEqual({ barKg: 20, perSide: [25, 25, 10, 1.25], remainderKg: 0 });
  });
  it("just the bar, or less than the bar", () => {
    expect(platesPerSide(20)).toEqual({ barKg: 20, perSide: [], remainderKg: 0 });
    expect(platesPerSide(15)).toEqual({ barKg: 20, perSide: [], remainderKg: -5 });
  });
  it("reports what can't be loaded with the available plates", () => {
    expect(platesPerSide(21)).toEqual({ barKg: 20, perSide: [], remainderKg: 1 });
    expect(platesPerSide(23)).toEqual({ barKg: 20, perSide: [1.25], remainderKg: 0.5 });
  });
  it("supports another bar weight", () => {
    expect(platesPerSide(35, 15)).toEqual({ barKg: 15, perSide: [10], remainderKg: 0 });
  });
  it("loads pounds with 45/35/25/10/5/2.5 lb plates on a 45 lb bar", () => {
    expect(PLATE_SETS.lb.bars[0]).toBe(45);
    expect(platesPerSide(135, 45, PLATES_LB)).toEqual({ barKg: 45, perSide: [45], remainderKg: 0 });
    expect(platesPerSide(225, 45, PLATES_LB)).toEqual({ barKg: 45, perSide: [45, 45], remainderKg: 0 });
    expect(platesPerSide(185, 45, PLATES_LB)).toEqual({ barKg: 45, perSide: [45, 25], remainderKg: 0 });
    expect(platesPerSide(100, 45, PLATES_LB)).toEqual({ barKg: 45, perSide: [25, 2.5], remainderKg: 0 });
    expect(platesPerSide(137, 45, PLATES_LB)).toEqual({ barKg: 45, perSide: [45], remainderKg: 2 });
  });
});

describe("custom plates and bars", () => {
  it("sorts and dedupes whatever order the plates come in", () => {
    expect(sortPlates([5, 20, 2.5, 20, 10])).toEqual([20, 10, 5, 2.5]);
    expect(platesPerSide(70, 20, [5, 20, 2.5, 10])).toEqual({ barKg: 20, perSide: [20, 5], remainderKg: 0 });
  });
  it("finds an exact load when heaviest-first would leave weight over", () => {
    // 30 per side: 20 first leaves 10 that a 15 can't make; 15 + 15 is exact.
    expect(platesPerSide(80, 20, [20, 15])).toEqual({ barKg: 20, perSide: [15, 15], remainderKg: 0 });
  });
  it("keeps heaviest-first when nothing exact exists, and loads small custom plates", () => {
    expect(platesPerSide(26, 20, [20, 15])).toEqual({ barKg: 20, perSide: [], remainderKg: 6 });
    expect(platesPerSide(21, 20, [0.5])).toEqual({ barKg: 20, perSide: [0.5], remainderKg: 0 });
  });
  it("works with a light custom bar", () => {
    expect(platesPerSide(17, 7, [5, 2.5])).toEqual({ barKg: 7, perSide: [5], remainderKg: 0 });
  });
  it("standard sets still use the fewest plates", () => {
    expect(platesPerSide(142.5)).toEqual({ barKg: 20, perSide: [25, 25, 10, 1.25], remainderKg: 0 });
  });
});
