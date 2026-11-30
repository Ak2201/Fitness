import type { Goal } from "@/lib/nutrition";
import { buildCardioPlan, type CardioPlan, type CardioType } from "./cardio";
import { EXERCISES, type Exercise, type Level } from "./library";
import { defaultProgression, type ProgressionRule } from "./progression";
import { liftingDays, recoveryDayFor } from "./schedule";
import { prescribe, selectSessionExercises, type Prescription } from "./selectExercises";
import { estimateSessionMinutes, exerciseCountForMinutes, extraSetsForMinutes } from "./sessionSize";
import { chooseSplit, type SplitId } from "./split";
import type { SessionType } from "./templates";

export interface ProgramInput {
  trainingDays: number;
  minutesPerSession: number;
  experience: Level;
  goal: Goal;
  cardioTypes: readonly CardioType[];
}

export interface ProgramSession {
  dayOfWeek: number;
  name: string;
  kind: "lifting" | "recovery";
  sessionType: SessionType | null;
  exercises: Prescription[];
  estimatedMinutes: number;
}

export interface Program {
  split: SplitId;
  deloadEveryWeeks: number;
  progression: ProgressionRule;
  sessions: ProgramSession[];
  cardio: CardioPlan;
}

/** The whole weekly program, deterministic for a given input. Plain data (JSON-safe). */
export function buildProgram(input: ProgramInput, library: readonly Exercise[] = EXERCISES): Program {
  const split = chooseSplit(input.trainingDays);
  const days = liftingDays(input.trainingDays);
  const recoveryDay = recoveryDayFor(input.trainingDays);
  const count = exerciseCountForMinutes(input.minutesPerSession);
  const extra = extraSetsForMinutes(input.minutesPerSession);
  const progression = defaultProgression(input.experience);

  const sessions: ProgramSession[] = split.sessions.map((planned, i) => {
    const exercises = selectSessionExercises(planned.type, planned.variant, count, input.experience, library).map(
      (e, idx) => prescribe(e, idx, input.experience, input.minutesPerSession, extra),
    );
    return {
      dayOfWeek: days[i],
      name: planned.name,
      kind: "lifting",
      sessionType: planned.type,
      exercises,
      estimatedMinutes: estimateSessionMinutes(exercises),
    };
  });

  if (recoveryDay) {
    sessions.push({
      dayOfWeek: recoveryDay,
      name: "Active recovery",
      kind: "recovery",
      sessionType: null,
      exercises: [],
      estimatedMinutes: 0,
    });
  }

  return {
    split: split.split,
    deloadEveryWeeks: progression.deload.everyWeeks,
    progression,
    sessions: sessions.sort((a, b) => a.dayOfWeek - b.dayOfWeek),
    cardio: buildCardioPlan({ goal: input.goal, cardioTypes: input.cardioTypes, liftingDays: days, recoveryDay }),
  };
}
