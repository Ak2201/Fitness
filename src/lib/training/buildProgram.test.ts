import { describe, expect, it } from "vitest";
import { buildProgram, type ProgramInput } from "./buildProgram";
import { EXERCISES_BY_SLUG } from "./library";
import { exerciseCountForMinutes } from "./sessionSize";

const base: ProgramInput = {
  trainingDays: 4,
  minutesPerSession: 60,
  experience: "intermediate",
  goal: "lose",
  cardioTypes: ["walking", "badminton"],
};
const lifting = (p: ReturnType<typeof buildProgram>) => p.sessions.filter((s) => s.kind === "lifting");
const slugs = (p: ReturnType<typeof buildProgram>, name: string) =>
  p.sessions.find((s) => s.name === name)!.exercises.map((e) => e.slug);

describe("buildProgram", () => {
  it.each([1, 2, 3, 4, 5, 6, 7])("%i days: right number of lifting sessions on distinct days", (days) => {
    const p = buildProgram({ ...base, trainingDays: days });
    expect(lifting(p)).toHaveLength(Math.min(days, 6));
    const all = p.sessions.map((s) => s.dayOfWeek);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toEqual([...all].sort((a, b) => a - b));
  });

  it.each([30, 45, 60, 75, 90, 120])("%i min: every session has the right exercise count", (minutes) => {
    for (const days of [3, 4, 5, 6]) {
      const p = buildProgram({ ...base, trainingDays: days, minutesPerSession: minutes });
      for (const s of lifting(p)) expect(s.exercises).toHaveLength(exerciseCountForMinutes(minutes));
    }
  });

  it("never repeats an exercise within a session (all splits, levels, lengths)", () => {
    for (const experience of ["beginner", "intermediate", "advanced"] as const)
      for (const days of [1, 2, 3, 4, 5, 6, 7])
        for (const minutes of [30, 60, 90]) {
          const p = buildProgram({ ...base, experience, trainingDays: days, minutesPerSession: minutes });
          for (const s of lifting(p)) {
            const ids = s.exercises.map((e) => e.slug);
            expect(new Set(ids).size, `${experience}/${days}d/${minutes}m/${s.name}`).toBe(ids.length);
          }
        }
  });

  it("A and B days use different exercises; repeated A days are identical", () => {
    const ul = buildProgram(base);
    expect(slugs(ul, "Upper A")).not.toEqual(slugs(ul, "Upper B"));
    expect(slugs(ul, "Lower A")).not.toEqual(slugs(ul, "Lower B"));

    const fb = buildProgram({ ...base, trainingDays: 3 });
    const [a1, b, a2] = lifting(fb);
    expect(a1.exercises).toEqual(a2.exercises);
    expect(a1.exercises).not.toEqual(b.exercises);
  });

  it("beginners only get beginner exercises", () => {
    const p = buildProgram({ ...base, experience: "beginner", trainingDays: 5, minutesPerSession: 75 });
    for (const s of lifting(p))
      for (const e of s.exercises) expect(EXERCISES_BY_SLUG.get(e.slug)!.level, e.slug).toBe("beginner");
  });

  it("intermediate lifters start with the main barbell lifts", () => {
    const p = buildProgram(base);
    expect(slugs(p, "Upper A")[0]).toBe("barbell-bench-press");
    expect(slugs(p, "Lower A")[0]).toBe("barbell-back-squat");
  });

  it("advanced lifters get standard isolation work by default, not niche moves", () => {
    const p = buildProgram({ ...base, experience: "advanced", trainingDays: 5, minutesPerSession: 75 });
    const legs = slugs(p, "Legs");
    expect(legs).toContain("leg-extension");
    expect(legs).toContain("lying-leg-curl");
  });

  it("main lifts are heavier: fewer reps and longer rest than isolation work", () => {
    const upper = buildProgram(base).sessions.find((s) => s.name === "Upper A")!;
    const main = upper.exercises[0];
    const iso = upper.exercises.find((e) => EXERCISES_BY_SLUG.get(e.slug)!.mechanic === "isolation")!;
    expect(main).toMatchObject({ sets: 4, repMin: 6, repMax: 8 });
    expect(main.restSeconds).toBeGreaterThan(iso.restSeconds);
    expect(iso.repMax).toBeGreaterThan(main.repMax);
  });

  it("90+ minute sessions add a set to the first four exercises", () => {
    const at75 = lifting(buildProgram({ ...base, minutesPerSession: 75 }))[0].exercises;
    const at90 = lifting(buildProgram({ ...base, minutesPerSession: 90 }))[0].exercises;
    expect(at90.slice(0, 4).map((e) => e.sets)).toEqual(at75.slice(0, 4).map((e) => e.sets + 1));
    expect(at90.slice(4).map((e) => e.sets)).toEqual(at75.slice(4).map((e) => e.sets));
  });

  it("session estimates stay close to the time available", () => {
    for (const minutes of [45, 60, 75, 90])
      for (const experience of ["beginner", "intermediate"] as const)
        for (const s of lifting(buildProgram({ ...base, experience, trainingDays: 3, minutesPerSession: minutes }))) {
          expect(s.estimatedMinutes, `${experience} ${minutes}`).toBeGreaterThanOrEqual(minutes * 0.6);
          expect(s.estimatedMinutes, `${experience} ${minutes}`).toBeLessThanOrEqual(minutes * 1.3);
        }
  });

  it("7 days adds a Sunday recovery day with no lifting", () => {
    const p = buildProgram({ ...base, trainingDays: 7 });
    const sunday = p.sessions.find((s) => s.dayOfWeek === 7)!;
    expect(sunday).toMatchObject({ kind: "recovery", exercises: [] });
  });

  it("includes progression data and cardio, and is deterministic + JSON-safe", () => {
    const p = buildProgram(base);
    expect(p.deloadEveryWeeks).toBe(8);
    expect(p.progression.type).toBe("double_progression");
    expect(p.cardio.sessions.length).toBe(3);
    expect(buildProgram(base)).toEqual(p);
    expect(JSON.parse(JSON.stringify(p))).toEqual(p);
  });
});
