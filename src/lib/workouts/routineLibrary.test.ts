import { describe, expect, it } from "vitest";
import { allowedForLevel, EXERCISES_BY_SLUG } from "@/lib/training/library";
import { saveRoutineSchema, routineSetSchema } from "@/lib/validation/routines";
import { dayOptions, filterPrograms, getProgram, NO_FILTERS, programCounts, programSets, programToRoutines, PROGRAMS } from "./routineLibrary";
import { cleanRoutineSets } from "./routines";
import { TRACKING_FIELDS } from "./tracking";

const ALLOWED_EQUIPMENT = { gym: null, dumbbells: new Set(["dumbbell", "bodyweight"]), bodyweight: new Set(["bodyweight"]) } as const;

describe("the routine library data", () => {
  it("has 8 to 12 programs with unique ids and names", () => {
    expect(PROGRAMS.length).toBeGreaterThanOrEqual(8);
    expect(PROGRAMS.length).toBeLessThanOrEqual(12);
    expect(new Set(PROGRAMS.map((p) => p.id)).size).toBe(PROGRAMS.length);
    expect(new Set(PROGRAMS.map((p) => p.name)).size).toBe(PROGRAMS.length);
  });

  it("uses only exercises that exist in the exercise library", () => {
    const missing = PROGRAMS.flatMap((p) => p.routines.flatMap((r) => r.exercises.map((e) => e.slug))).filter((s) => !EXERCISES_BY_SLUG.has(s));
    expect(missing).toEqual([]);
  });

  it("only uses equipment the program says it needs", () => {
    for (const p of PROGRAMS) {
      const allowed = ALLOWED_EQUIPMENT[p.equipment];
      if (!allowed) continue;
      for (const r of p.routines) for (const e of r.exercises) expect(allowed.has(EXERCISES_BY_SLUG.get(e.slug)!.equipment), `${p.id}: ${e.slug}`).toBe(true);
    }
  });

  it("only uses exercises suited to the program's level", () => {
    const tooHard = PROGRAMS.flatMap((p) => p.routines.flatMap((r) => r.exercises.filter((e) => !allowedForLevel(EXERCISES_BY_SLUG.get(e.slug)!, p.level)).map((e) => `${p.id}: ${e.slug}`)));
    expect(tooHard).toEqual([]);
  });

  it("gives reps to rep exercises and a time to timed ones", () => {
    for (const p of PROGRAMS)
      for (const r of p.routines)
        for (const e of r.exercises) {
          const f = TRACKING_FIELDS[EXERCISES_BY_SLUG.get(e.slug)!.trackingType];
          expect(f.reps ? e.reps !== undefined : e.seconds !== undefined, `${p.id}: ${e.slug}`).toBe(true);
          if (e.seconds !== undefined) expect(f.duration, `${p.id}: ${e.slug}`).toBe(true);
        }
  });

  it("turns every routine into something save_routine accepts, unchanged by the server's set cleaning", () => {
    for (const p of PROGRAMS) {
      for (const r of programToRoutines(p)) {
        const parsed = saveRoutineSchema.safeParse({ name: r.name, notes: r.notes, exercises: r.exercises });
        expect(parsed.success, `${p.id}: ${r.name} ${parsed.error?.message ?? ""}`).toBe(true);
        for (const e of r.exercises) {
          for (const s of e.sets) expect(routineSetSchema.safeParse(s).success).toBe(true);
          expect(cleanRoutineSets(EXERCISES_BY_SLUG.get(e.exerciseSlug)!.trackingType, e.sets)).toEqual(e.sets);
        }
      }
    }
  });

  it("pairs supersets (no superset of one) and has a plain description", () => {
    for (const p of PROGRAMS) {
      expect(p.description).not.toMatch(/hevy/i);
      for (const r of p.routines) {
        const counts = new Map<number, number>();
        for (const e of r.exercises) if (e.superset) counts.set(e.superset, (counts.get(e.superset) ?? 0) + 1);
        for (const n of counts.values()) expect(n).toBeGreaterThanOrEqual(2);
      }
    }
  });
});

describe("programSets", () => {
  it("puts warm-ups first, with no values, then working sets with the rep range", () => {
    const sets = programSets({ slug: "barbell-back-squat", sets: 2, reps: [5, 8], rest: 180, warmup: 1 });
    expect(sets.map((s) => s.type)).toEqual(["warmup", "normal", "normal"]);
    expect(sets[0]).toMatchObject({ repMin: null, repMax: null, weightKg: null, reps: null });
    expect(sets[1]).toMatchObject({ repMin: 5, repMax: 8, weightKg: null, reps: null, durationSeconds: null });
  });

  it("gives timed exercises a duration and no rep range", () => {
    expect(programSets({ slug: "plank", sets: 1, seconds: 30, rest: 60, warmup: 0 })).toEqual([
      { type: "normal", weightKg: null, reps: null, repMin: null, repMax: null, durationSeconds: 30, distanceM: null },
    ]);
  });
});

describe("filters", () => {
  it("returns everything with no filters", () => {
    expect(filterPrograms(PROGRAMS, NO_FILTERS)).toHaveLength(PROGRAMS.length);
  });

  it("combines level, equipment and days", () => {
    const r = filterPrograms(PROGRAMS, { level: "beginner", equipment: "bodyweight", days: 3 });
    expect(r.map((p) => p.id)).toEqual(["home-bodyweight-3"]);
    expect(filterPrograms(PROGRAMS, { ...NO_FILTERS, days: 6 }).every((p) => p.daysPerWeek === 6)).toBe(true);
    expect(filterPrograms(PROGRAMS, { level: "advanced", equipment: "bodyweight", days: null })).toEqual([]);
  });

  it("offers each days value once, ascending", () => {
    expect(dayOptions(PROGRAMS)).toEqual([...new Set(PROGRAMS.map((p) => p.daysPerWeek))].sort((a, b) => a - b));
  });
});

describe("getProgram and counts", () => {
  it("finds a program by id, else null", () => {
    expect(getProgram("full-body-3")?.name).toBe("Full body, 3 days");
    expect(getProgram("nope")).toBeNull();
  });

  it("counts routines and distinct exercises", () => {
    const p = getProgram("strength-5s-3")!;
    expect(programCounts(p)).toEqual({ routines: 2, exercises: 6 });
  });
});
