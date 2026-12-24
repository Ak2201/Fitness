import type { ProgramInput } from "../buildProgram";

/**
 * Inputs for the "existing programs don't change" check (Phase 19, My equipment): every level × day count × a few lengths
 * × two avoid lists. programs-before-equipment.json holds a short SHA-256 of
 * JSON.stringify(buildProgram(input)) for each, captured before equipment existed.
 */
export function goldenInputs(): ProgramInput[] {
  const out: ProgramInput[] = [];
  for (const experience of ["beginner", "intermediate", "advanced"] as const)
    for (const trainingDays of [1, 2, 3, 4, 5, 6, 7])
      for (const minutesPerSession of [30, 45, 60, 90])
        for (const avoid of [[], ["barbell-back-squat", "pull-up", "barbell-bench-press"]])
          out.push({ trainingDays, minutesPerSession, experience, goal: "lose", cardioTypes: ["walking"], avoid });
  return out;
}
