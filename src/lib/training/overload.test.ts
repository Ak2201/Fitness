import { describe, expect, it } from "vitest";
import { loadStep, nextLoad, planOverload, progressionHint, type PastSession } from "./overload";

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

describe("planOverload in pounds", () => {
  const LB = { weight: "lb" as const, distance: "mi" as const };
  const lbKg = (lb: number) => Math.round(lb * 0.45359237 * 100) / 100;

  it("adds weight in 5 lb steps and stores kg", () => {
    // 135 lb stored as 61.23 kg; every set hit the top of the range.
    const p = planOverload({ ...base, units: LB, history: [session("d", [s(61.23, 10), s(61.23, 10), s(61.23, 10)])] });
    expect(p.reason).toBe("add_weight");
    expect(p.sets[0]).toEqual({ setNumber: 1, weightKg: lbKg(140), reps: 6 });
    expect(p.explanation).toMatch(/\+5 lb/);
  });

  it("a 5 kg lower-body increment becomes 10 lb", () => {
    const p = planOverload({ ...base, incrementKg: 5, units: LB, history: [session("d", [s(lbKg(225), 10), s(lbKg(225), 10), s(lbKg(225), 10)])] });
    expect(p.sets[0].weightKg).toBe(lbKg(235));
  });

  it("explains reps targets in lb", () => {
    const p = planOverload({ ...base, units: LB, history: [session("d", [s(lbKg(95), 8), s(lbKg(95), 8), s(lbKg(95), 8)])] });
    expect(p.explanation).toMatch(/at 95 lb/);
    expect(p.sets[0].weightKg).toBe(lbKg(95));
  });

  it("stall reset and deload land on the 5 lb grid", () => {
    const missed = (d: string) => session(d, [s(lbKg(200), 6, null, 8), s(lbKg(200), 6, null, 8), s(lbKg(200), 6, null, 8)]);
    const p = planOverload({ ...base, units: LB, history: [missed("c"), missed("b"), missed("a")] });
    expect(p.reason).toBe("reset_after_stall");
    expect(p.sets[0].weightKg).toBe(lbKg(180));
    const d = planOverload({ ...base, units: LB, deload: { setsFactor: 0.5, loadFactor: 0.9 }, history: [session("d", [s(lbKg(135), 8), s(lbKg(135), 8), s(lbKg(135), 8)])] });
    expect(d.sets[0].weightKg).toBe(lbKg(120));
  });
});

describe("planOverload per tracking type", () => {
  it("reps only: no weight in the targets, reps keep going up", () => {
    const p = planOverload({ ...base, equipment: "bodyweight", trackingType: "bodyweight_reps", history: [session("d", [s(0, 12), s(0, 12), s(0, 10)])] });
    expect(p.sets.map((x) => [x.weightKg, x.reps])).toEqual([[null, 13], [null, 13], [null, 11]]);
    expect(p.explanation).toMatch(/bodyweight/);
    const first = planOverload({ ...base, equipment: "bodyweight", trackingType: "bodyweight_reps", history: [] });
    expect(first.sets[0]).toEqual({ setNumber: 1, weightKg: null, reps: 10 });
  });

  it("added weight goes up in plate steps once every set reaches the top", () => {
    const p = planOverload({ ...base, equipment: "bodyweight", trackingType: "weighted_bodyweight", history: [session("d", [s(10, 10), s(10, 10), s(10, 10)])] });
    expect(p.reason).toBe("add_weight");
    expect(p.sets[0]).toEqual({ setNumber: 1, weightKg: 12.5, reps: 6 });
  });

  it("assisted: reaching the top takes assistance away (never below 0)", () => {
    const p = planOverload({ ...base, equipment: "machine", trackingType: "assisted_bodyweight", history: [session("d", [s(30, 10), s(30, 10), s(30, 10)])] });
    expect(p.reason).toBe("add_weight");
    expect(p.sets[0]).toEqual({ setNumber: 1, weightKg: 27.5, reps: 6 });
    expect(p.explanation).toMatch(/−2\.5 kg assistance/);
    const low = planOverload({ ...base, equipment: "machine", trackingType: "assisted_bodyweight", history: [session("d", [s(2, 10), s(2, 10), s(2, 10)])] });
    expect(low.sets[0].weightKg).toBe(0);
  });

  it("assisted: the least-assisted set is the top set; a stall adds help back", () => {
    const p = planOverload({ ...base, equipment: "machine", trackingType: "assisted_bodyweight", history: [session("d", [s(20, 8), s(25, 10), s(25, 10)])] });
    expect(p.sets.map((x) => [x.weightKg, x.reps])).toEqual([[20, 9], [20, 6], [20, 6]]);
    const missed = (d: string) => session(d, [s(20, 6, null, 8), s(20, 6, null, 8), s(20, 6, null, 8)]);
    const r = planOverload({ ...base, equipment: "machine", trackingType: "assisted_bodyweight", history: [missed("c"), missed("b"), missed("a")] });
    expect(r.reason).toBe("reset_after_stall");
    expect(r.sets[0].weightKg).toBe(22.5);
  });

  it("timed holds: +5 seconds per set", () => {
    const hold = (d: number) => ({ weightKg: 0, reps: 0, rpe: null, targetReps: null, durationSeconds: d });
    const p = planOverload({ ...base, equipment: "bodyweight", trackingType: "duration", history: [session("d", [hold(45), hold(45), hold(40)])] });
    expect(p.reason).toBe("add_time");
    expect(p.sets).toEqual([50, 50, 45].map((d, i) => ({ setNumber: i + 1, weightKg: null, reps: null, durationSeconds: d })));
    expect(p.explanation).toMatch(/0:50, 0:50, 0:45/);
    const first = planOverload({ ...base, equipment: "bodyweight", trackingType: "duration", history: [] });
    expect(first.sets[0]).toEqual({ setNumber: 1, weightKg: null, reps: null, durationSeconds: null });
  });

  it("distance and time: last time's numbers to match or beat", () => {
    const run = { weightKg: 0, reps: 0, rpe: null, targetReps: null, distanceM: 5000, durationSeconds: 1500 };
    const p = planOverload({ ...base, sets: 1, equipment: "machine", trackingType: "distance_duration", history: [session("d", [run])] });
    expect(p.reason).toBe("match_last");
    expect(p.sets).toEqual([{ setNumber: 1, weightKg: null, reps: null, distanceM: 5000, durationSeconds: 1500 }]);
    expect(p.explanation).toBe("Match or beat last time: 5 km · 25:00.");
    const mi = planOverload({ ...base, sets: 1, equipment: "machine", trackingType: "distance_duration", units: { weight: "lb", distance: "mi" }, history: [session("d", [run])] });
    expect(mi.explanation).toBe("Match or beat last time: 3.11 mi · 25:00.");
  });

  it("weight and distance: same weight and distance as last time", () => {
    const carry = { weightKg: 40, reps: 0, rpe: null, targetReps: null, distanceM: 50 };
    const p = planOverload({ ...base, sets: 2, equipment: "dumbbell", trackingType: "weight_distance", history: [session("d", [carry])] });
    expect(p.sets).toEqual([1, 2].map((n) => ({ setNumber: n, weightKg: 40, reps: null, distanceM: 50 })));
  });
});

describe("progressionHint", () => {
  it("says the weight step in the user's unit, per tracking type", () => {
    const base = { sets: 3, repMax: 10, incrementKg: 2.5, equipment: "barbell" as const };
    expect(progressionHint({ ...base, type: "weight_reps" })).toBe("When all 3 sets reach 10 reps, add 2.5 kg next time.");
    expect(progressionHint({ ...base, type: "weight_reps", units: { weight: "lb", distance: "mi" } })).toBe("When all 3 sets reach 10 reps, add 5 lb next time.");
    expect(progressionHint({ ...base, incrementKg: 5, type: "weight_reps", units: { weight: "lb", distance: "mi" } })).toMatch(/add 10 lb/);
    expect(progressionHint({ ...base, type: "assisted_bodyweight" })).toMatch(/take 2\.5 kg of assistance away/);
    expect(progressionHint({ ...base, type: "duration" })).toMatch(/5 seconds longer/);
    expect(progressionHint({ ...base, type: "distance_duration" })).toMatch(/Match or beat/);
  });
});
