import { describe, expect, it } from "vitest";
import { parseUnits } from "@/lib/units";
import { unitsSchema } from "./units";

describe("unitsSchema", () => {
  it("accepts kg/lb and km/mi only", () => {
    expect(unitsSchema.safeParse({ weightUnit: "lb", distanceUnit: "mi" }).success).toBe(true);
    expect(unitsSchema.safeParse({ weightUnit: "stone", distanceUnit: "km" }).success).toBe(false);
    expect(unitsSchema.safeParse({ weightUnit: "kg" }).success).toBe(false);
  });
});

describe("parseUnits", () => {
  it("falls back to kg and km", () => {
    expect(parseUnits(null)).toEqual({ weight: "kg", distance: "km" });
    expect(parseUnits({ weight_unit: "lb", distance_unit: "mi" })).toEqual({ weight: "lb", distance: "mi" });
    expect(parseUnits({ weight_unit: "x", distance_unit: null })).toEqual({ weight: "kg", distance: "km" });
  });
});
