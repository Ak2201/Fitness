import { describe, expect, it } from "vitest";
import { buildCardioPlan } from "./cardio";
import { EXERCISES_BY_SLUG } from "./library";
import {
  defaultProgression,
  deloadPrescription,
  incrementFor,
  isDeloadWeek,
  nextWorkingWeight,
} from "./progression";
import { liftingDays, recoveryDayFor } from "./schedule";
import { estimateSessionMinutes, exerciseCountForMinutes, extraSetsForMinutes } from "./sessionSize";
import { chooseSplit } from "./split";

describe("chooseSplit (template selection by training days)", () => {
  const names = (n: number) => chooseSplit(n).sessions.map((s) => s.name);

  it("3 days = Full Body A/B/A", () => {
    expect(chooseSplit(3).split).toBe("full_body");
    expect(names(3)).toEqual(["Full Body A", "Full Body B", "Full Body A"]);
  });

  it("4 days = Upper/Lower/Upper/Lower", () => {
    expect(chooseSplit(4).split).toBe("upper_lower");
    expect(names(4)).toEqual(["Upper A", "Lower A", "Upper B", "Lower B"]);
  });

  it("5 days = Push/Pull/Legs/Upper/Lower", () => {
    expect(chooseSplit(5).split).toBe("ppl_upper_lower");
    expect(names(5)).toEqual(["Push", "Pull", "Legs", "Upper", "Lower"]);
  });

  it("1 and 2 days are full body", () => {
    expect(names(1)).toEqual(["Full Body"]);
    expect(names(2)).toEqual(["Full Body A", "Full Body B"]);
  });

  it("6 days = Push/Pull/Legs twice", () => {
    expect(chooseSplit(6).split).toBe("push_pull_legs");
    expect(names(6)).toEqual(["Push A", "Pull A", "Legs A", "Push B", "Pull B", "Legs B"]);
  });

  it("7 days caps lifting at 6 and adds a recovery day", () => {
    const s = chooseSplit(7);
    expect(s.sessions).toHaveLength(6);
    expect(s.recoveryDay).toBe(true);
    expect(chooseSplit(6).recoveryDay).toBe(false);
  });

  it("rejects out-of-range days", () => {
    expect(() => chooseSplit(0)).toThrow(RangeError);
    expect(() => chooseSplit(8)).toThrow(RangeError);
    expect(() => chooseSplit(3.5)).toThrow(RangeError);
  });
});

describe("exerciseCountForMinutes", () => {
  it.each([
    [15, 3],
    [30, 3],
    [45, 4],
    [60, 6],
    [75, 8],
    [90, 8],
    [120, 8],
    [180, 8],
  ])("%i min -> %i exercises", (minutes, count) => {
    expect(exerciseCountForMinutes(minutes)).toBe(count);
  });

  it("60-75 min sessions get 6-8 exercises", () => {
    for (let m = 60; m <= 75; m++) {
      expect(exerciseCountForMinutes(m)).toBeGreaterThanOrEqual(6);
      expect(exerciseCountForMinutes(m)).toBeLessThanOrEqual(8);
    }
  });

  it("never decreases as minutes increase", () => {
    let prev = 0;
    for (let m = 15; m <= 180; m++) {
      const c = exerciseCountForMinutes(m);
      expect(c).toBeGreaterThanOrEqual(prev);
      prev = c;
    }
  });

  it("long sessions add sets instead of exercises", () => {
    expect(extraSetsForMinutes(75)).toBe(0);
    expect(extraSetsForMinutes(90)).toBe(1);
  });
});

describe("estimateSessionMinutes", () => {
  it("adds warm-up plus work and rest time", () => {
    // warm-up 8 + 3 sets × (45 s + 120 s) = 8 + 8.25
    expect(estimateSessionMinutes([{ sets: 3, restSeconds: 120 }])).toBe(16);
  });
});

describe("schedule", () => {
  it.each([
    [1, [1]],
    [2, [1, 4]],
    [3, [1, 3, 5]],
    [4, [1, 2, 4, 5]],
    [5, [1, 2, 3, 5, 6]],
    [6, [1, 2, 3, 4, 5, 6]],
    [7, [1, 2, 3, 4, 5, 6]],
  ])("%i training days -> lifting on %j (1 = Monday)", (n, days) => {
    expect(liftingDays(n)).toEqual(days);
  });

  it("only 7 days gets a recovery day (Sunday)", () => {
    expect(recoveryDayFor(7)).toBe(7);
    expect(recoveryDayFor(6)).toBeNull();
  });

  it("3-day schedules never put lifting on back-to-back days", () => {
    const d = liftingDays(3);
    for (let i = 1; i < d.length; i++) expect(d[i] - d[i - 1]).toBeGreaterThan(1);
  });
});

describe("progression", () => {
  const rule = defaultProgression("intermediate");

  it("is stored as plain data", () => {
    expect(JSON.parse(JSON.stringify(rule))).toEqual(rule);
    expect(rule.type).toBe("double_progression");
  });

  it("deloads every 6 weeks for beginners, 8 otherwise", () => {
    expect(defaultProgression("beginner").deload.everyWeeks).toBe(6);
    expect(defaultProgression("intermediate").deload.everyWeeks).toBe(8);
    expect(defaultProgression("advanced").deload.everyWeeks).toBe(8);
  });

  it("adds weight only when every set hits the top of the rep range", () => {
    expect(nextWorkingWeight([{ weightKg: 60, reps: 10 }, { weightKg: 60, reps: 10 }, { weightKg: 60, reps: 10 }], 10, 2.5)).toBe(62.5);
    expect(nextWorkingWeight([{ weightKg: 60, reps: 10 }, { weightKg: 60, reps: 10 }, { weightKg: 60, reps: 9 }], 10, 2.5)).toBe(60);
    expect(nextWorkingWeight([{ weightKg: 60, reps: 12 }, { weightKg: 60, reps: 11 }], 10, 2.5)).toBe(62.5);
  });

  it("uses the heaviest working set and handles no history", () => {
    expect(nextWorkingWeight([{ weightKg: 55, reps: 10 }, { weightKg: 60, reps: 10 }], 10, 2.5)).toBe(62.5);
    expect(nextWorkingWeight([], 10, 2.5)).toBeNull();
  });

  it("uses bigger jumps for lower-body compounds than upper-body or isolation", () => {
    expect(incrementFor(EXERCISES_BY_SLUG.get("barbell-back-squat")!, rule)).toBe(5);
    expect(incrementFor(EXERCISES_BY_SLUG.get("barbell-bench-press")!, rule)).toBe(2.5);
    expect(incrementFor(EXERCISES_BY_SLUG.get("dumbbell-lateral-raise")!, rule)).toBe(1);
  });

  it("detects deload weeks", () => {
    expect([1, 5, 6, 7, 8, 16].map((w) => isDeloadWeek(w, 8))).toEqual([false, false, false, false, true, true]);
    expect(isDeloadWeek(6, 6)).toBe(true);
  });

  it("deload halves sets and takes at most 90% of the weight, rounded down to 2.5 kg", () => {
    expect(deloadPrescription(4, 100, rule)).toEqual({ sets: 2, weightKg: 90 });
    expect(deloadPrescription(3, 62.5, rule)).toEqual({ sets: 2, weightKg: 55 });
    expect(deloadPrescription(1, 20, rule)).toEqual({ sets: 1, weightKg: 17.5 });
  });
});

describe("buildCardioPlan", () => {
  it("lose: 3 sessions on rest days plus a 10k step target", () => {
    const p = buildCardioPlan({ goal: "lose", cardioTypes: ["walking"], liftingDays: [1, 3, 5], recoveryDay: null });
    expect(p.sessions).toHaveLength(3);
    expect(p.sessions.map((s) => s.dayOfWeek)).toEqual([2, 4, 6]);
    expect(p.dailySteps).toBe(10000);
  });

  it("maintain: 2 sessions; gain: 2 short sessions", () => {
    expect(buildCardioPlan({ goal: "maintain", cardioTypes: ["cycling"], liftingDays: [1, 3, 5], recoveryDay: null }).sessions).toHaveLength(2);
    const gain = buildCardioPlan({ goal: "gain", cardioTypes: ["running"], liftingDays: [1, 3, 5], recoveryDay: null });
    expect(gain.sessions).toHaveLength(2);
    for (const s of gain.sessions) expect(s.minutes).toBeLessThanOrEqual(20);
  });

  it("rotates through chosen types and treats badminton as a full session", () => {
    const p = buildCardioPlan({ goal: "lose", cardioTypes: ["badminton", "walking"], liftingDays: [1, 3, 5], recoveryDay: null });
    expect(p.sessions.map((s) => s.type)).toEqual(["badminton", "walking", "badminton"]);
    expect(p.sessions[0].minutes).toBe(60);
    expect(p.sessions[0].intensity).toBe("vigorous");
  });

  it("defaults to walking when nothing was chosen", () => {
    const p = buildCardioPlan({ goal: "maintain", cardioTypes: [], liftingDays: [1, 4], recoveryDay: null });
    expect(p.sessions.every((s) => s.type === "walking")).toBe(true);
  });

  it("puts cardio after lifting when there aren't enough rest days", () => {
    const p = buildCardioPlan({ goal: "lose", cardioTypes: ["walking"], liftingDays: [1, 2, 3, 4, 5, 6], recoveryDay: 7 });
    expect(p.sessions.map((s) => s.dayOfWeek)).toEqual([1, 4, 7]); // returned in weekday order
    expect(p.sessions.filter((s) => s.afterLifting)).toHaveLength(2);
  });

  it("keeps cardio after lifting short and easy (walking instead of badminton)", () => {
    const p = buildCardioPlan({ goal: "lose", cardioTypes: ["badminton"], liftingDays: [1, 2, 3, 5, 6], recoveryDay: null });
    const after = p.sessions.filter((s) => s.afterLifting);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ type: "walking", minutes: 20, intensity: "light" });
    expect(p.sessions.filter((s) => !s.afterLifting).every((s) => s.type === "badminton")).toBe(true);
  });

  it("limits HIIT to two sessions a week", () => {
    const p = buildCardioPlan({ goal: "lose", cardioTypes: ["hiit"], liftingDays: [1, 3, 5], recoveryDay: null });
    expect(p.sessions.filter((s) => s.type === "hiit")).toHaveLength(2);
    expect(p.sessions).toHaveLength(3);
  });

  it("reports weekly minutes", () => {
    const p = buildCardioPlan({ goal: "maintain", cardioTypes: ["cycling"], liftingDays: [1, 3, 5], recoveryDay: null });
    expect(p.weeklyMinutes).toBe(p.sessions.reduce((t, s) => t + s.minutes, 0));
  });
});
