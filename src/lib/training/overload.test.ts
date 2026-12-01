import { describe, expect, it } from "vitest";
import { loadStep, nextLoad, planOverload, type PastSession } from "./overload";

const base = { sets: 3, repMin: 6, repMax: 10, equipment: "barbell" as const, incrementKg: 2.5 };
const s = (weightKg: number, reps: number, rpe: number | null = null, targetReps: number | null = null) => ({
  weightKg,
  reps,
  rpe,
  targetReps,
});
const session = (date: string, sets: ReturnType<typeof s>[], isDeload = false): PastSession => ({ date, sets, isDeload });

describe("loadStep / nextLoad", () => {
  it("uses loadable steps per equipment", () => {
    expect(loadStep("barbell")).toBe(2.5);
    expect(loadStep("dumbbell")).toBe(2);
    expect(loadStep("kettlebell")).toBe(4);
    expect(loadStep("bodyweight")).toBe(0);
  });
  it("always goes up by at least one step and lands on a loadable weight", () => {
    expect(nextLoad(10, 2.5, 2.5)).toBe(12.5);
    expect(nextLoad(100, 5, 2.5)).toBe(105);
    expect(nextLoad(11, 2, 2)).toBe(14); // off-grid 11 → next loadable 14 (13 isn't a dumbbell)
    expect(nextLoad(10, 1, 2)).toBe(12); // increment smaller than the step rounds up to one step
  });
});

describe("planOverload", () => {
  it("first time: no weight yet, aim for the top of the range", () => {
    const p = planOverload({ ...base, history: [] });
    expect(p.reason).toBe("first_time");
    expect(p.sets).toEqual([1, 2, 3].map((n) => ({ setNumber: n, weightKg: null, reps: 10 })));
    expect(p.explanation).toMatch(/about 12 times, and stop at 10/);
  });

  it("10 kg × 8 → next target is 10 kg × 9 (one more rep per set)", () => {
    const p = planOverload({ ...base, history: [session("2026-11-30", [s(10, 8), s(10, 8), s(10, 7)])] });
    expect(p.reason).toBe("add_reps");
    expect(p.sets).toEqual([
      { setNumber: 1, weightKg: 10, reps: 9 },
      { setNumber: 2, weightKg: 10, reps: 9 },
      { setNumber: 3, weightKg: 10, reps: 8 },
    ]);
    expect(p.explanation).toMatch(/\+1 rep/);
  });

  it("reps never go past the top of the range", () => {
    const p = planOverload({ ...base, history: [session("d", [s(10, 10), s(10, 9), s(10, 9)])] });
    expect(p.sets.map((x) => x.reps)).toEqual([10, 10, 10]);
  });

  it("below the range: target is at least the bottom of the range", () => {
    const p = planOverload({ ...base, history: [session("d", [s(10, 4), s(10, 3), s(10, 3)])] });
    expect(p.sets.map((x) => x.reps)).toEqual([6, 6, 6]);
  });

  it("every set at the top → add weight and drop reps to the bottom", () => {
    const p = planOverload({ ...base, history: [session("d", [s(10, 10), s(10, 10), s(10, 10)])] });
    expect(p.reason).toBe("add_weight");
    expect(p.sets).toEqual([1, 2, 3].map((n) => ({ setNumber: n, weightKg: 12.5, reps: 6 })));
    expect(p.explanation).toMatch(/\+2\.5 kg/);
  });

  it("doing fewer sets than planned doesn't count as all at the top", () => {
    const p = planOverload({ ...base, history: [session("d", [s(10, 10), s(10, 10)])] });
    expect(p.reason).toBe("add_reps");
    expect(p.sets[2]).toEqual({ setNumber: 3, weightKg: 10, reps: 10 });
    expect(p.explanation).toMatch(/^Same weight: get all 3 sets to 10 reps at 10 kg/);
  });

  it("lower-body barbell lifts go up 5 kg; dumbbells in 2 kg steps", () => {
    const squat = planOverload({ ...base, incrementKg: 5, history: [session("d", [s(100, 10), s(100, 10), s(100, 10)])] });
    expect(squat.sets[0].weightKg).toBe(105);
    const db = planOverload({ ...base, equipment: "dumbbell", incrementKg: 2, history: [session("d", [s(12, 10), s(12, 10), s(12, 10)])] });
    expect(db.sets[0].weightKg).toBe(14);
  });

  it("an all-out set (RPE 10) that fell short repeats the same target", () => {
    const p = planOverload({
      ...base,
      history: [session("d", [s(40, 9, 9, 9), s(40, 7, 10, 9), s(40, 6, 10, 8)])],
    });
    expect(p.reason).toBe("repeat_hard");
    expect(p.sets.map((x) => x.reps)).toEqual([9, 9, 8]);
    expect(p.sets.every((x) => x.weightKg === 40)).toBe(true);
  });

  it("missing the target three sessions in a row drops the weight ~10% and resets reps", () => {
    const missed = (d: string) => session(d, [s(60, 7, 9, 8), s(60, 6, 9, 8), s(60, 6, 9, 8)]);
    const p = planOverload({ ...base, history: [missed("d3"), missed("d2"), missed("d1")] });
    expect(p.reason).toBe("reset_after_stall");
    expect(p.sets.every((x) => x.weightKg === 52.5 && x.reps === 6)).toBe(true); // floor(54 / 2.5) * 2.5
    expect(p.stalledSessions).toBe(3);
  });

  it("without stored targets, a stall is no improvement in total reps at the same weight", () => {
    const same = (d: string) => session(d, [s(60, 8), s(60, 7), s(60, 7)]);
    expect(planOverload({ ...base, history: [same("d4"), same("d3"), same("d2"), same("d1")] }).reason).toBe("reset_after_stall");
    expect(planOverload({ ...base, history: [same("d3"), same("d2"), same("d1")] }).reason).toBe("add_reps"); // only 2 non-improvements
  });

  it("two misses then a hit is not a stall", () => {
    const missed = (d: string) => session(d, [s(60, 7, null, 8), s(60, 7, null, 8), s(60, 7, null, 8)]);
    const hit = session("d4", [s(60, 8, null, 8), s(60, 8, null, 8), s(60, 8, null, 8)]);
    expect(planOverload({ ...base, history: [hit, missed("d3"), missed("d2")] }).reason).toBe("add_reps");
  });

  it("deload sessions are ignored as history", () => {
    const p = planOverload({
      ...base,
      history: [session("d2", [s(9, 6), s(9, 6)], true), session("d1", [s(10, 8), s(10, 8), s(10, 8)])],
    });
    expect(p.sets[0]).toEqual({ setNumber: 1, weightKg: 10, reps: 9 });
  });

  it("deload week: fewer sets and lighter weight, explained", () => {
    const p = planOverload({
      ...base,
      deload: { setsFactor: 0.5, loadFactor: 0.9 },
      history: [session("d", [s(100, 8), s(100, 8), s(100, 8), s(100, 8)])],
      sets: 4,
    });
    expect(p.reason).toBe("deload");
    expect(p.sets).toEqual([1, 2].map((n) => ({ setNumber: n, weightKg: 90, reps: 9 })));
    expect(p.explanation).toMatch(/Deload week/);
  });

  it("bodyweight: keep adding reps (no weight to add), even past the range", () => {
    const p = planOverload({ ...base, equipment: "bodyweight", incrementKg: 0, history: [session("d", [s(0, 10), s(0, 10), s(0, 10)])] });
    expect(p.reason).toBe("add_reps");
    expect(p.sets.map((x) => [x.weightKg, x.reps])).toEqual([[0, 11], [0, 11], [0, 11]]);
  });

  it("uses the heaviest working weight; lighter back-off sets aim at the bottom of the range", () => {
    const p = planOverload({ ...base, history: [session("d", [s(50, 8), s(45, 10), s(45, 10)])] });
    expect(p.sets).toEqual([
      { setNumber: 1, weightKg: 50, reps: 9 },
      { setNumber: 2, weightKg: 50, reps: 6 },
      { setNumber: 3, weightKg: 50, reps: 6 },
    ]);
  });
});
