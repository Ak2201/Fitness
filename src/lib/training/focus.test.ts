import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import golden from "./__fixtures__/programs-before-equipment.json";
import { goldenInputs } from "./__fixtures__/goldenInputs";
import { buildProgram } from "./buildProgram";
import { focusChanges, isTrainingFocus, TRAINING_FOCUSES, type TrainingFocus } from "./focus";
import { EXERCISES, type Exercise, type Level } from "./library";
import { prescribe } from "./selectExercises";

const hash = (p: unknown) => createHash("sha256").update(JSON.stringify(p)).digest("hex").slice(0, 16);
const LEVELS: Level[] = ["beginner", "intermediate", "advanced"];
const compound = EXERCISES.find((e) => e.mechanic === "compound") as Exercise;
const isolation = EXERCISES.find((e) => e.mechanic === "isolation") as Exercise;

/** Reps, sets and rest without the slug, for the table checks. */
const p = (e: Exercise, index: number, level: Level, minutes: number, focus: TrainingFocus) => {
  const { sets, repMin, repMax, restSeconds } = prescribe(e, index, level, minutes, 0, focus);
  return { sets, reps: `${repMin}-${repMax}`, rest: restSeconds };
};

describe("training focus: Muscle is exactly today's numbers", () => {
  it("prescribe(…, 'muscle') equals the call without a focus for every exercise, position, level, length and extra sets", () => {
    for (const e of EXERCISES)
      for (const index of [0, 1, 2, 3, 4, 6])
        for (const level of LEVELS)
          for (const minutes of [30, 45, 60, 90])
            for (const extra of [0, 1])
              expect(prescribe(e, index, level, minutes, extra, "muscle")).toEqual(prescribe(e, index, level, minutes, extra));
  });

  it("buildProgram with focus 'muscle' gives the programs captured before focus existed (byte-identical)", () => {
    const inputs = goldenInputs();
    expect(golden).toHaveLength(inputs.length);
    inputs.forEach((input, i) => {
      expect(hash(buildProgram({ ...input, focus: "muscle" })), `input ${i}`).toBe(golden[i]);
    });
  });
});

describe("training focus table (intermediate and advanced)", () => {
  for (const level of ["intermediate", "advanced"] as const) {
    it(`${level}: main lifts, other compounds and isolation per focus`, () => {
      // Muscle: as before.
      expect(p(compound, 0, level, 60, "muscle")).toEqual({ sets: 4, reps: "6-8", rest: 150 });
      expect(p(compound, 0, level, 45, "muscle")).toEqual({ sets: 3, reps: "6-8", rest: 150 });
      expect(p(compound, 2, level, 60, "muscle")).toEqual({ sets: 3, reps: "8-12", rest: 120 });
      expect(p(isolation, 3, level, 60, "muscle")).toEqual({ sets: 3, reps: "10-15", rest: 75 });

      // Strength: 3–5 with one more set and 180 s on main lifts; 6–8 other compounds; 8–12 isolation.
      expect(p(compound, 0, level, 60, "strength")).toEqual({ sets: 5, reps: "3-5", rest: 180 });
      expect(p(compound, 1, level, 45, "strength")).toEqual({ sets: 4, reps: "3-5", rest: 180 });
      expect(p(compound, 2, level, 60, "strength")).toEqual({ sets: 3, reps: "6-8", rest: 120 });
      expect(p(isolation, 3, level, 60, "strength")).toEqual({ sets: 3, reps: "8-12", rest: 75 });

      // Fat loss & fitness: higher reps, 30 s less rest.
      expect(p(compound, 0, level, 60, "fat_loss")).toEqual({ sets: 4, reps: "8-10", rest: 120 });
      expect(p(compound, 2, level, 60, "fat_loss")).toEqual({ sets: 3, reps: "10-12", rest: 90 });
      expect(p(isolation, 3, level, 60, "fat_loss")).toEqual({ sets: 3, reps: "12-15", rest: 45 });

      // General health: 60–90 s rest, one set fewer on isolation.
      expect(p(compound, 0, level, 60, "general")).toEqual({ sets: 4, reps: "8-12", rest: 90 });
      expect(p(compound, 2, level, 60, "general")).toEqual({ sets: 3, reps: "10-12", rest: 90 });
      expect(p(isolation, 3, level, 60, "general")).toEqual({ sets: 2, reps: "12-15", rest: 60 });
    });
  }

  it("an isolation exercise in the first two slots is not a main lift", () => {
    expect(p(isolation, 0, "intermediate", 60, "strength")).toEqual({ sets: 3, reps: "8-12", rest: 75 });
  });

  it("extra sets for long sessions still go to the first four exercises", () => {
    expect(prescribe(compound, 0, "advanced", 90, 1, "strength").sets).toBe(6);
    expect(prescribe(isolation, 4, "advanced", 90, 1, "general").sets).toBe(2);
  });
});

describe("training focus for beginners: gentle ranges whatever the focus", () => {
  it("only Strength changes anything: main lifts at 5–8", () => {
    for (const focus of TRAINING_FOCUSES) {
      expect(p(compound, 2, "beginner", 60, focus)).toEqual({ sets: 3, reps: "8-12", rest: 90 });
      expect(p(isolation, 3, "beginner", 60, focus)).toEqual({ sets: 2, reps: "12-15", rest: 60 });
      expect(p(compound, 0, "beginner", 60, focus)).toEqual({ sets: 3, reps: focus === "strength" ? "5-8" : "8-10", rest: 120 });
    }
  });
});

describe("every focus stays inside what the database accepts", () => {
  it("sets 1–10, reps 1–50 with min ≤ max, rest 15–600", () => {
    for (const focus of TRAINING_FOCUSES)
      for (const e of [compound, isolation])
        for (const index of [0, 1, 2, 3, 4])
          for (const level of LEVELS)
            for (const minutes of [15, 30, 45, 60, 90, 180])
              for (const extra of [0, 1, 2]) {
                const r = prescribe(e, index, level, minutes, extra, focus);
                expect(r.sets).toBeGreaterThanOrEqual(1);
                expect(r.sets).toBeLessThanOrEqual(10);
                expect(r.repMin).toBeGreaterThanOrEqual(1);
                expect(r.repMax).toBeLessThanOrEqual(50);
                expect(r.repMin).toBeLessThanOrEqual(r.repMax);
                expect(r.restSeconds).toBeGreaterThanOrEqual(15);
                expect(r.restSeconds).toBeLessThanOrEqual(600);
              }
  });
});

describe("buildProgram threads the focus", () => {
  const base = { trainingDays: 4, minutesPerSession: 60, experience: "intermediate" as const, goal: "lose" as const, cardioTypes: [] };

  it("Strength gives 3–5 on the main lifts; the exercises themselves don't change", () => {
    const muscle = buildProgram(base);
    const strength = buildProgram({ ...base, focus: "strength" });
    expect(strength.sessions.map((s) => s.exercises.map((e) => e.slug))).toEqual(muscle.sessions.map((s) => s.exercises.map((e) => e.slug)));
    const first = strength.sessions.find((s) => s.kind === "lifting")!.exercises[0];
    expect([first.repMin, first.repMax]).toEqual([3, 5]);
  });

  it("no focus is the same as 'muscle'", () => {
    expect(buildProgram({ ...base, focus: "muscle" })).toEqual(buildProgram(base));
  });
});

describe("focus helpers", () => {
  it("isTrainingFocus accepts only the four values", () => {
    for (const f of TRAINING_FOCUSES) expect(isTrainingFocus(f)).toBe(true);
    expect(isTrainingFocus("cardio")).toBe(false);
    expect(isTrainingFocus(null)).toBe(false);
  });

  it("describes what each focus changes, honestly for beginners", () => {
    expect(focusChanges("muscle", "intermediate")).toMatch(/6–8/);
    expect(focusChanges("strength", "advanced")).toMatch(/3–5/);
    expect(focusChanges("strength", "beginner")).toMatch(/5–8/);
    expect(focusChanges("fat_loss", "beginner")).toMatch(/beginner/i);
    expect(focusChanges("fat_loss", "intermediate")).not.toMatch(/superset/i);
  });
});
