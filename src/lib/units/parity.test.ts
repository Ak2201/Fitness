import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { displayDistance, displayWeight, distanceInputToM, formatDuration, weightInputToKg, type DistanceScale, type DistanceUnit, type WeightUnit } from "./index";

/**
 * tests/fixtures/units-parity.json is shared with the Apple Watch app (watch/FitPlanCore tests), so both
 * convert and round kg/lb and km/mi exactly the same way. If this fails, update both sides together.
 */
const fx = JSON.parse(readFileSync(join(process.cwd(), "tests/fixtures/units-parity.json"), "utf8"));

describe("units parity fixture", () => {
  it("matches the web app's conversions", () => {
    for (const c of fx.displayWeight) expect(displayWeight(c.kg, c.unit as WeightUnit), JSON.stringify(c)).toBe(c.value);
    for (const c of fx.weightInputToKg) expect(weightInputToKg(c.value, c.unit as WeightUnit), JSON.stringify(c)).toBe(c.kg);
    for (const c of fx.displayDistance) expect(displayDistance(c.m, c.unit as DistanceUnit, c.scale as DistanceScale), JSON.stringify(c)).toBe(c.value);
    for (const c of fx.distanceInputToM) expect(distanceInputToM(c.value, c.unit as DistanceUnit, c.scale as DistanceScale), JSON.stringify(c)).toBe(c.m);
    for (const c of fx.formatDuration) expect(formatDuration(c.seconds)).toBe(c.text);
  });
});
