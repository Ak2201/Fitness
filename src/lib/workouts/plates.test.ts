import { describe, expect, it } from "vitest";
import { PLATE_SETS, PLATES_LB, platesPerSide } from "./plates";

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
