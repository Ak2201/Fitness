import { describe, expect, it } from "vitest";
import { buildProgram } from "./buildProgram";
import { toWeekDays } from "./week";

describe("toWeekDays", () => {
  it("lays out lifting and cardio across Mon–Sun", () => {
    const p = buildProgram({ trainingDays: 3, minutesPerSession: 60, experience: "beginner", goal: "lose", cardioTypes: ["walking"] });
    const sessions = p.sessions.map((s, i) => ({
      id: `s${i}`,
      day_of_week: s.dayOfWeek,
      name: s.name,
      kind: s.kind,
      exerciseCount: s.exercises.length,
      minutes: s.estimatedMinutes,
    }));
    const week = toWeekDays(sessions, p.cardio);
    expect(week).toHaveLength(7);
    expect(week.map((d) => d.session?.name ?? null)).toEqual([
      "Full Body A",
      null,
      "Full Body B",
      null,
      "Full Body A",
      null,
      null,
    ]);
    expect(week.filter((d) => d.cardio.length).map((d) => d.dayOfWeek)).toEqual([2, 4, 6]);
  });

  it("handles a missing cardio plan", () => {
    expect(toWeekDays([], null).every((d) => d.session === null && d.cardio.length === 0)).toBe(true);
  });
});
