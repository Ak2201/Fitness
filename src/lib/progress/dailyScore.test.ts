import { describe, expect, it } from "vitest";
import { calorieFraction, dailyScore, DEFAULT_STEP_GOAL, isGymDay, SCORE_WEIGHTS, type DailyScoreInput } from "./dailyScore";

const full: DailyScoreInput = {
  calories: { eaten: 2000, target: 2000 },
  protein: { eatenG: 150, targetG: 150 },
  training: { gymDay: true, workoutsDone: 1 },
  water: { ml: 2500, goalMl: 2500 },
  steps: { steps: 9000, goal: DEFAULT_STEP_GOAL },
};

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("calorieFraction", () => {
  it("gives full points within ±10% of the target", () => {
    expect(calorieFraction(2000, 2000)).toBe(1);
    expect(calorieFraction(1800, 2000)).toBe(1);
    expect(calorieFraction(2200, 2000)).toBe(1);
  });
  it("counts progress up to the band while the day is still going", () => {
    expect(calorieFraction(900, 2000)).toBeCloseTo(0.5);
    expect(calorieFraction(0, 2000)).toBe(0);
  });
  it("tapers above the band and reaches zero at 35% over", () => {
    expect(calorieFraction(2450, 2000)).toBeCloseTo(0.5);
    expect(calorieFraction(2700, 2000)).toBe(0);
    expect(calorieFraction(4000, 2000)).toBe(0);
  });
});

describe("isGymDay", () => {
  it("uses ISO weekdays (Monday = 1)", () => {
    expect(isGymDay("2026-12-21", [1, 3, 5])).toBe(true); // Monday
    expect(isGymDay("2026-12-22", [1, 3, 5])).toBe(false); // Tuesday
    expect(isGymDay("2026-12-27", [7])).toBe(true); // Sunday
  });
});

describe("dailyScore", () => {
  it("scores a perfect day 100 with all five parts", () => {
    const s = dailyScore(full);
    expect(s.score).toBe(100);
    expect(s.parts.map((p) => p.id)).toEqual(["calories", "protein", "training", "water", "steps"]);
    expect(sum(s.parts.map((p) => p.maxPoints))).toBe(100);
    expect(s.parts.map((p) => p.maxPoints)).toEqual([SCORE_WEIGHTS.calories, SCORE_WEIGHTS.protein, SCORE_WEIGHTS.training, SCORE_WEIGHTS.water, SCORE_WEIGHTS.steps]);
  });

  it("returns a null score when nothing has data", () => {
    const s = dailyScore({ calories: null, protein: null, training: null, water: null, steps: null });
    expect(s.score).toBeNull();
    expect(s.parts).toEqual([]);
  });

  it("a quiet rest day with nothing else logged has no score yet", () => {
    const s = dailyScore({ calories: null, protein: null, training: { gymDay: false, workoutsDone: 0 }, water: null, steps: null });
    expect(s.score).toBeNull();
    const done = dailyScore({ calories: null, protein: null, training: { gymDay: true, workoutsDone: 1 }, water: null, steps: null });
    expect(done.score).toBe(100);
  });

  it("leaves out parts without data and re-weights the rest to 100", () => {
    const s = dailyScore({ ...full, water: null, steps: null });
    expect(s.parts.map((p) => p.id)).toEqual(["calories", "protein", "training"]);
    expect(sum(s.parts.map((p) => p.maxPoints))).toBe(100);
    expect(s.score).toBe(100);
    // 30 : 25 : 20 scaled to 100 → 40 : 33.3 : 26.7
    expect(s.parts.map((p) => p.maxPoints)).toEqual([40, 33, 27]);
  });

  it("part points always add up to the score", () => {
    const s = dailyScore({
      calories: { eaten: 1300, target: 2100 },
      protein: { eatenG: 77, targetG: 160 },
      training: { gymDay: true, workoutsDone: 0 },
      water: { ml: 1250, goalMl: 3000 },
      steps: { steps: 4321, goal: 8000 },
    });
    expect(s.score).toBe(sum(s.parts.map((p) => p.points)));
    expect(s.score).toBeGreaterThan(0);
    expect(s.score).toBeLessThan(60);
  });

  it("a gym day without a workout scores 0 for training, kindly worded", () => {
    const s = dailyScore({ ...full, training: { gymDay: true, workoutsDone: 0 } });
    const t = s.parts.find((p) => p.id === "training")!;
    expect(t.points).toBe(0);
    expect(t.detail).toMatch(/still time/i);
    expect(s.score).toBe(80);
  });

  it("a rest day earns training points whether you rest or catch up a session", () => {
    const rested = dailyScore({ ...full, training: { gymDay: false, workoutsDone: 0 } }).parts.find((p) => p.id === "training")!;
    const extra = dailyScore({ ...full, training: { gymDay: false, workoutsDone: 1 } }).parts.find((p) => p.id === "training")!;
    expect(rested.points).toBe(rested.maxPoints);
    expect(extra.points).toBe(extra.maxPoints);
    expect(rested.label).toBe("Rest day");
  });

  it("protein and water cap at full points, steps use the goal", () => {
    const s = dailyScore({ calories: null, protein: { eatenG: 300, targetG: 150 }, training: null, water: { ml: 5000, goalMl: 2500 }, steps: { steps: 4000, goal: 8000 } });
    expect(s.parts.find((p) => p.id === "protein")!.points).toBe(s.parts.find((p) => p.id === "protein")!.maxPoints);
    const steps = s.parts.find((p) => p.id === "steps")!;
    expect(steps.points).toBe(Math.round(steps.maxPoints / 2));
  });

  it("ignores parts whose target is zero or missing", () => {
    const s = dailyScore({ ...full, calories: { eaten: 500, target: 0 }, protein: { eatenG: 10, targetG: 0 } });
    expect(s.parts.map((p) => p.id)).toEqual(["training", "water", "steps"]);
  });

  it("uses friendly wording for being over calories", () => {
    const s = dailyScore({ ...full, calories: { eaten: 2600, target: 2000 } });
    const c = s.parts.find((p) => p.id === "calories")!;
    expect(c.detail).toMatch(/600 kcal over/);
    expect(c.detail).not.toMatch(/bad|fail/i);
  });

  it("gives an encouraging headline for each band", () => {
    expect(dailyScore(full).headline).toMatch(/great/i);
    expect(dailyScore({ ...full, training: { gymDay: true, workoutsDone: 0 }, water: { ml: 0, goalMl: 2500 } }).headline).toMatch(/good/i);
    expect(dailyScore({ calories: { eaten: 0, target: 2000 }, protein: null, training: null, water: null, steps: null }).headline).toMatch(/every|start/i);
  });
});
