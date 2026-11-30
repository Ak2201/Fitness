import type { SessionType } from "./templates";
import { SESSION_TYPE_LABELS } from "./templates";

export type SplitId = "full_body" | "upper_lower" | "ppl_upper_lower" | "push_pull_legs";

export interface PlannedSession {
  type: SessionType;
  /** 0 = A, 1 = B. Variants pick different exercises for the same slots. */
  variant: 0 | 1;
  name: string;
}

export interface Split {
  split: SplitId;
  sessions: PlannedSession[];
  /** True when the user asked for 7 days: 6 lifting days plus one recovery/cardio day. */
  recoveryDay: boolean;
}

export const SPLIT_LABELS: Record<SplitId, string> = {
  full_body: "Full Body",
  upper_lower: "Upper / Lower",
  ppl_upper_lower: "Push / Pull / Legs / Upper / Lower",
  push_pull_legs: "Push / Pull / Legs",
};

const s = (type: SessionType, variant: 0 | 1, suffix: "A" | "B" | "" = ""): PlannedSession => ({
  type,
  variant,
  name: suffix ? `${SESSION_TYPE_LABELS[type]} ${suffix}` : SESSION_TYPE_LABELS[type],
});

/** Workout template chosen by training days per week (1–7). */
export function chooseSplit(trainingDays: number): Split {
  if (!Number.isInteger(trainingDays) || trainingDays < 1 || trainingDays > 7) {
    throw new RangeError("trainingDays must be a whole number from 1 to 7");
  }
  switch (trainingDays) {
    case 1:
      return { split: "full_body", sessions: [s("full_body", 0)], recoveryDay: false };
    case 2:
      return { split: "full_body", sessions: [s("full_body", 0, "A"), s("full_body", 1, "B")], recoveryDay: false };
    case 3:
      return {
        split: "full_body",
        sessions: [s("full_body", 0, "A"), s("full_body", 1, "B"), s("full_body", 0, "A")],
        recoveryDay: false,
      };
    case 4:
      return {
        split: "upper_lower",
        sessions: [s("upper", 0, "A"), s("lower", 0, "A"), s("upper", 1, "B"), s("lower", 1, "B")],
        recoveryDay: false,
      };
    case 5:
      return {
        split: "ppl_upper_lower",
        sessions: [s("push", 0), s("pull", 0), s("legs", 0), s("upper", 1), s("lower", 1)],
        recoveryDay: false,
      };
    default: {
      // 6 or 7: Push/Pull/Legs twice. Never more than 6 lifting days.
      const sessions = [
        s("push", 0, "A"),
        s("pull", 0, "A"),
        s("legs", 0, "A"),
        s("push", 1, "B"),
        s("pull", 1, "B"),
        s("legs", 1, "B"),
      ];
      return { split: "push_pull_legs", sessions, recoveryDay: trainingDays === 7 };
    }
  }
}
