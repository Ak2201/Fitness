import { describe, expect, it } from "vitest";
import { allowedForLevel, EXERCISES, LEVELS, PATTERNS, type Level, type Pattern } from "./library";
import { SESSION_TEMPLATES } from "./templates";

describe("exercise library", () => {
  it("has at least 60 exercises", () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(60);
  });

  it("has unique slugs and names", () => {
    expect(new Set(EXERCISES.map((e) => e.slug)).size).toBe(EXERCISES.length);
    expect(new Set(EXERCISES.map((e) => e.name.toLowerCase())).size).toBe(EXERCISES.length);
  });

  it("covers every movement pattern", () => {
    for (const p of PATTERNS) expect(EXERCISES.some((e) => e.pattern === p), p).toBe(true);
  });

  it("never lists the primary muscle as a secondary muscle", () => {
    for (const e of EXERCISES) expect(e.secondaryMuscles, e.slug).not.toContain(e.primaryMuscle);
  });

  // The generator must never run out of candidates: for each level, every pattern needs at least as many
  // exercises as the most times it appears in one session (so no exercise repeats within a session).
  it.each(LEVELS)("has enough %s exercises to fill every template without repeats", (level: Level) => {
    for (const [type, slots] of Object.entries(SESSION_TEMPLATES)) {
      const demand = new Map<Pattern, number>();
      for (const p of slots) demand.set(p, (demand.get(p) ?? 0) + 1);
      for (const [pattern, needed] of demand) {
        const available = EXERCISES.filter((e) => e.pattern === pattern && allowedForLevel(e, level)).length;
        expect(available, `${type}/${pattern} for ${level}`).toBeGreaterThanOrEqual(needed);
      }
    }
  });

  it("gives beginners at least two options for the main compound patterns (A/B variety)", () => {
    for (const p of ["squat", "hinge", "horizontal_push", "vertical_push", "horizontal_pull", "vertical_pull"] as const) {
      const n = EXERCISES.filter((e) => e.pattern === p && e.level === "beginner").length;
      expect(n, p).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("allowedForLevel", () => {
  const advancedLift = EXERCISES.find((e) => e.level === "advanced")!;
  const beginnerLift = EXERCISES.find((e) => e.level === "beginner")!;
  it("beginners only get beginner exercises", () => {
    expect(allowedForLevel(beginnerLift, "beginner")).toBe(true);
    expect(allowedForLevel(advancedLift, "beginner")).toBe(false);
  });
  it("advanced lifters can get anything", () => {
    expect(allowedForLevel(beginnerLift, "advanced")).toBe(true);
    expect(allowedForLevel(advancedLift, "advanced")).toBe(true);
  });
});
