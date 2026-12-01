import { describe, expect, it } from "vitest";
import { platesPerSide } from "./plates";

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
});
