import type { Goal } from "@/lib/nutrition";
import { buildCardioPlan, type CardioPlan, type CardioType } from "./cardio";
import type { EquipmentItem } from "./equipment";
import type { TrainingFocus } from "./focus";
import { PROGRAM_EXERCISES, type Exercise, type Level } from "./library";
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
  /** Weekdays (1 = Mon … 7 = Sun) the user can go to the gym; length must equal trainingDays. */
  gymDays?: readonly number[];
  /** Days chosen per cardio type; types without days are placed automatically. */
  cardioDays?: Partial<Record<CardioType, readonly number[]>>;
  /** Exercises to avoid (slugs, from workout settings): left out wherever another option exists. */
  avoid?: readonly string[];
  /** Your equipment (Phase 19, workout settings): exercises you can't do are left out wherever another option exists. */
  equipment?: readonly EquipmentItem[];
  /** Training focus (Phase 19, stored on the plan): changes only sets × reps × rest. Undefined = "muscle". */
  focus?: TrainingFocus;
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
export function buildProgram(input: ProgramInput, library: readonly Exercise[] = PROGRAM_EXERCISES): Program {
  const split = chooseSplit(input.trainingDays);
  let days = liftingDays(input.trainingDays);
  let recoveryDay = recoveryDayFor(input.trainingDays);
  if (input.gymDays) {
    const chosen = [...new Set(input.gymDays)].sort((a, b) => a - b);
    if (chosen.length !== input.trainingDays || chosen.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) {
      throw new RangeError("gymDays must be trainingDays distinct weekdays from 1 to 7");
    }
    days = chosen.slice(0, split.sessions.length);
    recoveryDay = split.recoveryDay ? (chosen[split.sessions.length] ?? null) : null;
  }
  const count = exerciseCountForMinutes(input.minutesPerSession);
  const extra = extraSetsForMinutes(input.minutesPerSession);
  const progression = defaultProgression(input.experience);
  const avoid = new Set(input.avoid ?? []);

  const sessions: ProgramSession[] = split.sessions.map((planned, i) => {
    const exercises = selectSessionExercises(planned.type, planned.variant, count, input.experience, library, avoid, { equipment: input.equipment }).map(
      (e, idx) => prescribe(e, idx, input.experience, input.minutesPerSession, extra, input.focus),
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
    cardio: buildCardioPlan({
      goal: input.goal,
      cardioTypes: input.cardioTypes,
      liftingDays: days,
      recoveryDay,
      fixedDays: input.cardioDays,
    }),
  };
}
