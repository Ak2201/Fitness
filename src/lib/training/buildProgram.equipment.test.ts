import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import golden from "./__fixtures__/programs-before-equipment.json";
import { goldenInputs } from "./__fixtures__/goldenInputs";
import { buildProgram, type ProgramInput } from "./buildProgram";
import { canDo, defaultsForPlace, type EquipmentItem } from "./equipment";
import { EXERCISES_BY_SLUG, PROGRAM_EXERCISES } from "./library";
import { exerciseCountForMinutes } from "./sessionSize";
import { selectSessionExercises } from "./selectExercises";
import { parseWorkoutSettings, programPrefs } from "@/lib/workouts/settings";

const hash = (p: unknown) => createHash("sha256").update(JSON.stringify(p)).digest("hex").slice(0, 16);
const lifting = (p: ReturnType<typeof buildProgram>) => p.sessions.filter((s) => s.kind === "lifting");

describe("buildProgram with My equipment (Phase 19)", () => {
  it("without equipment, or with the default settings, programs are byte-identical to before equipment existed", () => {
    const inputs = goldenInputs();
    expect(golden).toHaveLength(inputs.length);
    const defaults = programPrefs(parseWorkoutSettings({}));
    inputs.forEach((input, i) => {
      expect(hash(buildProgram(input)), `input ${i}`).toBe(golden[i]);
      expect(hash(buildProgram({ ...input, equipment: defaults.equipment })), `input ${i} (default equipment)`).toBe(golden[i]);
    });
  });

  it("programPrefs passes the avoid list and the equipment items", () => {
    const s = parseWorkoutSettings({ avoidExercises: ["pull-up"], equipment: { place: "home_gym" } });
    expect(programPrefs(s)).toEqual({ avoid: ["pull-up"], equipment: defaultsForPlace("home_gym") });
  });

  it("leaves out exercises you can't do wherever there's another option", () => {
    const items = defaultsForPlace("home_gym");
    const p = buildProgram({ trainingDays: 4, minutesPerSession: 60, experience: "intermediate", goal: "lose", cardioTypes: [], equipment: items });
    for (const s of lifting(p))
      for (const e of s.exercises) {
        const ex = EXERCISES_BY_SLUG.get(e.slug)!;
        // Home gym: every slot has an option except these (no cable/machine move left for them).
        if (!canDo(ex, items)) expect(["chest_iso", "lateral_delt", "rear_delt", "quad_iso", "hamstring_iso", "calf", "triceps", "biceps", "core", "glute"]).toContain(ex.pattern);
      }
    // The big compound slots all use home gym kit.
    const upper = lifting(p).find((s) => s.name.startsWith("Upper"))!;
    for (const e of upper.exercises.slice(0, 4)) expect(canDo(EXERCISES_BY_SLUG.get(e.slug)!, items), e.slug).toBe(true);
  });

  it("falls back to a move from the whole library for the same pattern (bodyweight included)", () => {
    const picks = selectSessionExercises("lower", 0, 4, "beginner", PROGRAM_EXERCISES, new Set(), { equipment: [] });
    expect(picks.map((e) => e.pattern)).toEqual(["squat", "hinge", "lunge", "quad_iso"]);
    expect(picks[0].slug).toBe("bodyweight-squat"); // not in the plan builder's first 90
    expect(canDo(picks[2], [])).toBe(true);
    expect(canDo(picks[3], [])).toBe(true);
  });

  it("keeps the original exercise when nothing at your level fits (never drops a slot)", () => {
    // Bodyweight only, beginner: no bar, so no vertical pull is possible.
    const picks = selectSessionExercises("pull", 0, 1, "beginner", PROGRAM_EXERCISES, new Set(), { equipment: [] });
    expect(picks).toHaveLength(1);
    expect(picks[0].slug).toBe(selectSessionExercises("pull", 0, 1, "beginner")[0].slug);
  });

  it("prefers an exercise you can do over the avoid list, and a non-avoided one over an avoided one", () => {
    const items: EquipmentItem[] = ["dumbbell", "bench"];
    const free = selectSessionExercises("lower", 0, 1, "beginner", PROGRAM_EXERCISES, new Set(), { equipment: items });
    expect(free[0].slug).toBe("goblet-squat");
    const avoided = selectSessionExercises("lower", 0, 1, "beginner", PROGRAM_EXERCISES, new Set(["goblet-squat"]), { equipment: items });
    expect(avoided[0].slug).not.toBe("goblet-squat");
    expect(canDo(avoided[0], items)).toBe(true);
  });

  it("every place, level, split and length: right counts, no repeats, never throws", () => {
    for (const place of ["big_gym", "small_gym", "home_gym", "bodyweight"] as const)
      for (const experience of ["beginner", "intermediate", "advanced"] as const)
        for (const trainingDays of [1, 2, 3, 4, 5, 6, 7])
          for (const minutesPerSession of [30, 60, 90]) {
            const input: ProgramInput = { trainingDays, minutesPerSession, experience, goal: "maintain", cardioTypes: [], equipment: defaultsForPlace(place) };
            const p = buildProgram(input);
            for (const s of lifting(p)) {
              const ids = s.exercises.map((e) => e.slug);
              expect(ids, `${place}/${experience}/${trainingDays}/${minutesPerSession}`).toHaveLength(exerciseCountForMinutes(minutesPerSession));
              expect(new Set(ids).size).toBe(ids.length);
            }
          }
  });

  it("is deterministic", () => {
    const input: ProgramInput = { trainingDays: 3, minutesPerSession: 45, experience: "advanced", goal: "gain", cardioTypes: [], equipment: defaultsForPlace("small_gym") };
    expect(buildProgram(input)).toEqual(buildProgram(input));
  });
});
