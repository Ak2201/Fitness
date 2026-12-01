import { describe, expect, it } from "vitest";
import { asTrackingType, formatSet, isPerformed, keepFieldsFor, setVolumeKg, TRACKING_FIELDS, TRACKING_TYPES, usesE1RM, weightColumn } from "./tracking";

const KG = { weight: "kg", distance: "km" } as const;
const LB = { weight: "lb", distance: "mi" } as const;
const all = { weightKg: 20, reps: 8, durationSeconds: 90, distanceM: 5000 };

describe("tracking types", () => {
  it("every type has fields and unknown values fall back to weight and reps", () => {
    for (const t of TRACKING_TYPES) expect(TRACKING_FIELDS[t]).toBeDefined();
    expect(asTrackingType("duration")).toBe("duration");
    expect(asTrackingType("nonsense")).toBe("weight_reps");
    expect(asTrackingType(null)).toBe("weight_reps");
  });

  it("keeps only the values a type uses", () => {
    expect(keepFieldsFor("weight_reps", all)).toEqual({ weightKg: 20, reps: 8, durationSeconds: null, distanceM: null });
    expect(keepFieldsFor("bodyweight_reps", all)).toEqual({ weightKg: null, reps: 8, durationSeconds: null, distanceM: null });
    expect(keepFieldsFor("duration", all)).toEqual({ weightKg: null, reps: null, durationSeconds: 90, distanceM: null });
    expect(keepFieldsFor("distance_duration", all)).toEqual({ weightKg: null, reps: null, durationSeconds: 90, distanceM: 5000 });
    expect(keepFieldsFor("weight_distance", all)).toEqual({ weightKg: 20, reps: null, durationSeconds: null, distanceM: 5000 });
  });

  it("volume only for loaded reps; e1RM only for weight and reps", () => {
    expect(setVolumeKg("weight_reps", all)).toBe(160);
    expect(setVolumeKg("weighted_bodyweight", all)).toBe(160);
    expect(setVolumeKg("assisted_bodyweight", all)).toBe(0);
    expect(setVolumeKg("duration", all)).toBe(0);
    expect(usesE1RM("weight_reps")).toBe(true);
    expect(usesE1RM("duration")).toBe(false);
    expect(usesE1RM("weighted_bodyweight")).toBe(false);
  });

  it("a set counts as done when its main measure is above zero", () => {
    expect(isPerformed("weight_reps", { weightKg: 50, reps: 0 })).toBe(false);
    expect(isPerformed("bodyweight_reps", { reps: 5 })).toBe(true);
    expect(isPerformed("duration", { durationSeconds: 0 })).toBe(false);
    expect(isPerformed("distance_duration", { durationSeconds: 600 })).toBe(true);
    expect(isPerformed("weight_distance", { weightKg: 40, distanceM: 30 })).toBe(true);
  });

  it("formats sets per type and unit", () => {
    expect(formatSet("weight_reps", { weightKg: 60, reps: 8 }, KG, { compact: true })).toBe("60 × 8");
    expect(formatSet("weight_reps", { weightKg: 61.23, reps: 5 }, LB)).toBe("135 lb × 5");
    expect(formatSet("bodyweight_reps", { reps: 12 }, KG)).toBe("12 reps");
    expect(formatSet("weighted_bodyweight", { weightKg: 10, reps: 8 }, KG)).toBe("+10 kg × 8");
    expect(formatSet("weighted_bodyweight", { weightKg: 0, reps: 8 }, KG)).toBe("8 reps");
    expect(formatSet("assisted_bodyweight", { weightKg: 20, reps: 8 }, KG, { compact: true })).toBe("−20 × 8");
    expect(formatSet("duration", { durationSeconds: 75 }, KG)).toBe("1:15");
    expect(formatSet("distance_duration", { distanceM: 5000, durationSeconds: 1500 }, KG)).toBe("5 km · 25:00");
    expect(formatSet("distance_duration", { distanceM: 4828.03 }, LB)).toBe("3 mi");
    expect(formatSet("weight_distance", { weightKg: 40, distanceM: 50 }, KG)).toBe("40 kg · 50 m");
  });

  it("weight column headers show added or assisting weight", () => {
    expect(weightColumn("weight_reps", LB)).toBe("lb");
    expect(weightColumn("weighted_bodyweight", KG)).toBe("+kg");
    expect(weightColumn("assisted_bodyweight", KG)).toBe("−kg");
  });
});
