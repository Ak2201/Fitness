import { describe, expect, it } from "vitest";
import { applyAvoidChange, avoidChangeSchema, avoidedInProgram, avoidedLast, isAvoided, markAvoided, MAX_AVOID, withoutAvoided } from "./avoid";
import { buildProgram, type ProgramInput } from "./buildProgram";
import { PROGRAM_EXERCISES } from "./library";
import { selectSessionExercises } from "./selectExercises";

const ex = (slug: string) => ({ slug });

describe("avoid list helpers", () => {
  it("filters, reorders and marks by slug", () => {
    const list = [ex("a"), ex("b"), ex("c")];
    expect(isAvoided("b", ["b"])).toBe(true);
    expect(isAvoided("b", new Set<string>())).toBe(false);
    expect(withoutAvoided(list, ["b"]).map((e) => e.slug)).toEqual(["a", "c"]);
    expect(avoidedLast(list, ["a"]).map((e) => e.slug)).toEqual(["b", "c", "a"]);
    expect(avoidedLast(list, []).map((e) => e.slug)).toEqual(["a", "b", "c"]);
    expect(markAvoided(list, ["c"])).toEqual([ex("a"), ex("b"), { slug: "c", avoided: true }]);
  });

  it("adds without duplicates, removes, and refuses past the cap", () => {
    expect(applyAvoidChange(["a"], { slug: "b", avoid: true })).toEqual({ ok: true, list: ["a", "b"] });
    expect(applyAvoidChange(["a", "b"], { slug: "a", avoid: true })).toEqual({ ok: true, list: ["a", "b"] });
    expect(applyAvoidChange(["a", "a", "b"], { slug: "a", avoid: false })).toEqual({ ok: true, list: ["b"] });
    const full = Array.from({ length: MAX_AVOID }, (_, i) => `x-${i}`);
    expect(applyAvoidChange(full, { slug: "y", avoid: true }).ok).toBe(false);
    expect(applyAvoidChange(full, { slug: "x-1", avoid: false })).toMatchObject({ ok: true });
  });

  it("validates the change input", () => {
    expect(avoidChangeSchema.safeParse({ slug: "barbell-back-squat", avoid: true }).success).toBe(true);
    expect(avoidChangeSchema.safeParse({ slug: "Bad Slug", avoid: true }).success).toBe(false);
    expect(avoidChangeSchema.safeParse({ slug: "a", avoid: "yes" }).success).toBe(false);
  });

  it("lists the avoided exercises a program uses, once each", () => {
    const program = { routines: [{ exercises: [ex("a"), ex("b")] }, { exercises: [ex("b"), ex("c")] }] };
    expect(avoidedInProgram(program, ["b", "c", "z"])).toEqual(["b", "c"]);
    expect(avoidedInProgram(program, [])).toEqual([]);
  });
});

describe("plan builder respects the avoid list", () => {
  const base: ProgramInput = { trainingDays: 4, minutesPerSession: 60, experience: "intermediate", goal: "lose", cardioTypes: [] };
  const all = (p: ReturnType<typeof buildProgram>) => p.sessions.flatMap((s) => s.exercises.map((e) => e.slug));

  it("an empty avoid list changes nothing", () => {
    expect(buildProgram({ ...base, avoid: [] })).toEqual(buildProgram(base));
    for (const days of [1, 3, 5, 6]) expect(buildProgram({ ...base, trainingDays: days, avoid: [] })).toEqual(buildProgram({ ...base, trainingDays: days }));
  });

  it("leaves avoided exercises out when there's another option", () => {
    const usual = all(buildProgram(base));
    const avoid = [usual[0], usual[1]];
    const p = buildProgram({ ...base, avoid });
    for (const slug of avoid) expect(all(p)).not.toContain(slug);
  });

  it("still fills every slot when a whole pattern is avoided", () => {
    const squats = PROGRAM_EXERCISES.filter((e) => e.pattern === "squat").map((e) => e.slug);
    for (const experience of ["beginner", "intermediate", "advanced"] as const) {
      const picked = selectSessionExercises("lower", 0, 6, experience, PROGRAM_EXERCISES, new Set(squats));
      expect(picked).toHaveLength(6);
      expect(new Set(picked.map((e) => e.slug)).size).toBe(6);
    }
  });
});
