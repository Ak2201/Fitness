import type { Muscle, Pattern } from "@/lib/training/library";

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
