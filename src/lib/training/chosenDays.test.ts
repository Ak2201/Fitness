import { describe, expect, it } from "vitest";
import { buildProgram } from "./buildProgram";
import { buildCardioPlan } from "./cardio";

const base = { minutesPerSession: 60, experience: "intermediate" as const, goal: "lose" as const };

describe("buildProgram with chosen gym days", () => {
  it("puts sessions on the days the user picked", () => {
    const p = buildProgram({ ...base, trainingDays: 4, gymDays: [2, 3, 5, 6], cardioTypes: [] });
    expect(p.sessions.filter((s) => s.kind === "lifting").map((s) => s.dayOfWeek)).toEqual([2, 3, 5, 6]);
  });

  it("7 chosen days → 6 lifting days and the last one is recovery", () => {
    const p = buildProgram({ ...base, trainingDays: 7, gymDays: [1, 2, 3, 4, 5, 6, 7], cardioTypes: [] });
    expect(p.sessions.find((s) => s.kind === "recovery")?.dayOfWeek).toBe(7);
    expect(p.sessions.filter((s) => s.kind === "lifting")).toHaveLength(6);
  });

  it("rejects a day list that doesn't match trainingDays", () => {
    expect(() => buildProgram({ ...base, trainingDays: 3, gymDays: [1, 2], cardioTypes: [] })).toThrow(RangeError);
    expect(() => buildProgram({ ...base, trainingDays: 1, gymDays: [8], cardioTypes: [] })).toThrow(RangeError);
  });

  it("without gymDays, keeps the default spread (back-compatible)", () => {
    const p = buildProgram({ ...base, trainingDays: 3, cardioTypes: [] });
    expect(p.sessions.map((s) => s.dayOfWeek)).toEqual([1, 3, 5]);
  });
});

describe("buildCardioPlan with chosen days", () => {
  it("badminton only on Sat and Sun → exactly those days, nothing else added", () => {
    const c = buildCardioPlan({ goal: "lose", cardioTypes: ["badminton"], liftingDays: [1, 2, 4, 5], recoveryDay: null, fixedDays: { badminton: [6, 7] } });
    expect(c.sessions.map((s) => [s.dayOfWeek, s.type, s.minutes])).toEqual([
      [6, "badminton", 60],
      [7, "badminton", 60],
    ]);
    expect(c.weeklyMinutes).toBe(120);
  });

  it("badminton every weekday is allowed; on gym days it's marked as after lifting", () => {
    const c = buildCardioPlan({ goal: "maintain", cardioTypes: ["badminton"], liftingDays: [1, 3], recoveryDay: null, fixedDays: { badminton: [1, 2, 3, 4, 5] } });
    expect(c.sessions).toHaveLength(5);
    expect(c.sessions.filter((s) => s.afterLifting).map((s) => s.dayOfWeek)).toEqual([1, 3]);
  });

  it("mixes fixed days with automatic placement for types without days, avoiding used days", () => {
    const c = buildCardioPlan({ goal: "lose", cardioTypes: ["badminton", "walking"], liftingDays: [1, 2, 4, 5], recoveryDay: null, fixedDays: { badminton: [6] } });
    const days = c.sessions.map((s) => s.dayOfWeek);
    expect(new Set(days).size).toBe(days.length);
    expect(c.sessions.filter((s) => s.type === "badminton").map((s) => s.dayOfWeek)).toEqual([6]);
    expect(c.sessions).toHaveLength(3); // lose → 3 a week in total
  });
});
