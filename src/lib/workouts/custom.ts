import type { Equipment, Muscle, Pattern } from "@/lib/training/library";
import type { TrackingType } from "@/lib/workouts/tracking";

/** A movement pattern for a custom exercise (drives its default weight step). */
export function patternForMuscle(muscle: Muscle, mechanic: "compound" | "isolation"): Pattern {
  const compound: Partial<Record<Muscle, Pattern>> = {
    chest: "horizontal_push",
    back: "horizontal_pull",
    lats: "vertical_pull",
    shoulders: "vertical_push",
    quads: "squat",
    hamstrings: "hinge",
    glutes: "hinge",
    lower_back: "hinge",
    triceps: "horizontal_push",
    biceps: "horizontal_pull",
    forearms: "carry",
    cardio: "cardio",
  };
  const isolation: Partial<Record<Muscle, Pattern>> = {
    chest: "chest_iso",
    shoulders: "lateral_delt",
    rear_delts: "rear_delt",
    quads: "quad_iso",
    hamstrings: "hamstring_iso",
    glutes: "glute",
    calves: "calf",
    biceps: "biceps",
    triceps: "triceps",
    abs: "core",
    forearms: "biceps",
    traps: "rear_delt",
    back: "rear_delt",
    lats: "vertical_pull",
    lower_back: "core",
    cardio: "cardio",
  };
  return (mechanic === "compound" ? compound[muscle] : isolation[muscle]) ?? (mechanic === "compound" ? "horizontal_push" : "core");
}

/** "custom-" + 10 random lowercase hex characters. */
export function customSlug(random: () => number = Math.random): string {
  return `custom-${Array.from({ length: 10 }, () => Math.floor(random() * 16).toString(16)).join("")}`;
}

/** What an edit of a custom exercise may change (validated by customExerciseEditSchema). */
export interface CustomExerciseEdit {
  name: string;
  primaryMuscle: Muscle;
  secondaryMuscles: readonly Muscle[];
  equipment: Equipment;
  mechanic: "compound" | "isolation";
  trackingType: TrackingType;
}

export type CustomExerciseUpdate =
  | {
      ok: true;
      row: {
        name: string;
        primary_muscle: Muscle;
        secondary_muscles: Muscle[];
        equipment: Equipment;
        mechanic: "compound" | "isolation";
        pattern: Pattern;
        tracking_type: TrackingType;
      };
    }
  | { ok: false; field: "trackingType"; error: string };

/**
 * The row to write for an edited custom exercise. The pattern is always recomputed here. The tracking type can only
 * change while nothing uses the exercise: logged sets and routine sets are stored in the old type's fields, and
 * switching would make their history, records and charts mean something else.
 */
export function planCustomExerciseUpdate(
  edit: CustomExerciseEdit,
  current: { trackingType: TrackingType },
  usage: { loggedSets: number; routineUses: number },
): CustomExerciseUpdate {
  if (edit.trackingType !== current.trackingType && (usage.loggedSets > 0 || usage.routineUses > 0)) {
    return {
      ok: false,
      field: "trackingType",
      error:
        usage.loggedSets > 0
          ? "This exercise already has logged sets, so how it's measured can't change. Create a new exercise instead."
          : "A routine uses this exercise, so how it's measured can't change. Remove it from your routines first.",
    };
  }
  return {
    ok: true,
    row: {
      name: edit.name,
      primary_muscle: edit.primaryMuscle,
      secondary_muscles: edit.secondaryMuscles.filter((m) => m !== edit.primaryMuscle),
      equipment: edit.equipment,
      mechanic: edit.mechanic,
      pattern: patternForMuscle(edit.primaryMuscle, edit.mechanic),
      tracking_type: edit.trackingType,
    },
  };
}
