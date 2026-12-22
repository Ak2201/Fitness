import { describe, expect, it } from "vitest";
import { KG_PER_LB } from "@/lib/units";
import { prependWarmups, warmupSets } from "./warmup";

describe("warmupSets", () => {
  it("barbell in kg: bar × 10, 40% × 8, 60% × 5, 80% × 3 rounded to 2.5 kg", () => {
    expect(warmupSets(100, { unit: "kg", equipment: "barbell" })).toEqual([
      { weightKg: 20, reps: 10 },
      { weightKg: 40, reps: 8 },
      { weightKg: 60, reps: 5 },
      { weightKg: 80, reps: 3 },
    ]);
    expect(warmupSets(87.5, { unit: "kg", equipment: "barbell" })).toEqual([
      { weightKg: 20, reps: 10 },
      { weightKg: 35, reps: 8 }, // 35
      { weightKg: 52.5, reps: 5 }, // 52.5
      { weightKg: 70, reps: 3 }, // 70
    ]);
  });

  it("light working weights drop steps that round to the bar or repeat a weight", () => {
    expect(warmupSets(30, { unit: "kg", equipment: "barbell" })).toEqual([
      { weightKg: 20, reps: 10 },
      { weightKg: 25, reps: 3 },
    ]);
    expect(warmupSets(20, { unit: "kg", equipment: "barbell" })).toEqual([]);
    expect(warmupSets(0, { unit: "kg", equipment: "barbell" })).toEqual([]);
  });

  it("barbell in lb: 45 lb bar and 5 lb steps, stored in kg", () => {
    const sets = warmupSets(225 * KG_PER_LB, { unit: "lb", equipment: "barbell" });
    expect(sets.map((s) => Math.round((s.weightKg / KG_PER_LB) * 4) / 4)).toEqual([45, 90, 135, 180]);
    expect(sets.map((s) => s.reps)).toEqual([10, 8, 5, 3]);
  });

  it("dumbbells/machines: no empty-bar step, 2.5 kg steps", () => {
    expect(warmupSets(30, { unit: "kg", equipment: "dumbbell" })).toEqual([
      { weightKg: 12.5, reps: 8 },
      { weightKg: 17.5, reps: 5 },
      { weightKg: 25, reps: 3 },
    ]);
  });

  it("every warm-up is lighter than the working weight and increasing", () => {
    for (const kg of [22.5, 41, 63, 140, 222.5]) {
      const sets = warmupSets(kg, { unit: "kg", equipment: "barbell" });
      sets.forEach((s, i) => {
        expect(s.weightKg).toBeLessThan(kg);
        if (i > 0) expect(s.weightKg).toBeGreaterThan(sets[i - 1].weightKg);
      });
    }
  });

  it("your own steps: order doesn't matter, warm-ups still go up in weight", () => {
    const steps = [
      { percent: 70, reps: 2 },
      { percent: 50, reps: 5 },
      { percent: 0, reps: 12 },
    ];
    expect(warmupSets(100, { unit: "kg", equipment: "barbell", steps })).toEqual([
      { weightKg: 20, reps: 12 },
      { weightKg: 50, reps: 5 },
      { weightKg: 70, reps: 2 },
    ]);
  });

  it("your own plates and bars: rounds to pairs of your smallest plate, empty bar is your first bar", () => {
    // Smallest plate 5 kg → 10 kg steps; first bar 15 kg.
    expect(warmupSets(100, { unit: "kg", equipment: "barbell", plates: [20, 10, 5], bars: [15, 20] })).toEqual([
      { weightKg: 15, reps: 10 },
      { weightKg: 45, reps: 8 }, // 40 → 15 + 3 × 10
      { weightKg: 65, reps: 5 },
      { weightKg: 85, reps: 3 },
    ]);
    // lb: 35 lb bar, 2.5 lb smallest plate → 5 lb steps.
    const sets = warmupSets(200 * KG_PER_LB, { unit: "lb", equipment: "barbell", plates: [45, 2.5], bars: [35] });
    expect(sets.map((s) => Math.round((s.weightKg / KG_PER_LB) * 4) / 4)).toEqual([35, 80, 120, 160]);
  });

  it("custom steps", () => {
    expect(warmupSets(100, { unit: "kg", equipment: "machine", steps: [{ percent: 50, reps: 5 }] })).toEqual([{ weightKg: 50, reps: 5 }]);
  });
});

describe("prependWarmups", () => {
  it("warm-ups become sets 1…n and planned sets keep their targets, moved down", () => {
    const out = prependWarmups(
      [
        { setNumber: 1, weightKg: 100, reps: 5 },
        { setNumber: 2, weightKg: 100, reps: 5, setType: "failure" as const },
      ],
      3,
      [
        { weightKg: 20, reps: 10 },
        { weightKg: 60, reps: 5 },
      ],
    );
    expect(out).toEqual({
      targetSets: 5,
      targets: [
        { setNumber: 1, weightKg: 20, reps: 10, setType: "warmup" },
        { setNumber: 2, weightKg: 60, reps: 5, setType: "warmup" },
        { setNumber: 3, weightKg: 100, reps: 5 },
        { setNumber: 4, weightKg: 100, reps: 5, setType: "failure" },
      ],
    });
  });
  it("refuses to go over 20 sets", () => {
    expect(prependWarmups([], 18, [{ weightKg: 20, reps: 10 }, { weightKg: 40, reps: 8 }, { weightKg: 60, reps: 5 }])).toBeNull();
  });
});
