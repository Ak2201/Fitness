import { z } from "zod";
import { EQUIPMENT, MUSCLES } from "@/lib/training/library";
import { TRACKING_TYPES } from "@/lib/workouts/tracking";

/** A custom exercise's slug (library rows can never be edited or archived). Ownership is checked by RLS. */
export const customExerciseSlugSchema = z.string().max(80).regex(/^custom-[a-z0-9]+(-[a-z0-9]+)*$/, "Unknown exercise");

/** Secondary muscles: up to six, duplicates dropped. Use with noPrimaryInSecondary on the parent object. */
export const secondaryMusclesSchema = z
  .array(z.enum(MUSCLES, { error: "Choose a muscle" }))
  .max(6, "Choose up to six other muscles")
  .default([])
  .transform((ms) => [...new Set(ms)]);

/** The main muscle can't also be listed as a secondary one. */
export function noPrimaryInSecondary(v: { primaryMuscle: string; secondaryMuscles: readonly string[] }, ctx: z.RefinementCtx) {
  if (v.secondaryMuscles.includes(v.primaryMuscle)) {
    ctx.addIssue({ code: "custom", path: ["secondaryMuscles"], message: "The main muscle is already counted" });
  }
}

/** Editing one of your custom exercises from the Exercises page. */
export const customExerciseEditSchema = z
  .object({
    slug: customExerciseSlugSchema,
    name: z.string().trim().min(2, "Name is too short").max(80, "Name is too long"),
    primaryMuscle: z.enum(MUSCLES, { error: "Choose a muscle" }),
    secondaryMuscles: secondaryMusclesSchema,
    equipment: z.enum(EQUIPMENT, { error: "Choose equipment" }),
    mechanic: z.enum(["compound", "isolation"]),
    trackingType: z.enum(TRACKING_TYPES, { error: "Choose how it's measured" }),
  })
  .superRefine(noPrimaryInSecondary);
export type CustomExerciseEditInput = z.infer<typeof customExerciseEditSchema>;

/** Archive (hide from pickers and the library list; history stays) or restore a custom exercise. */
export const archiveExerciseSchema = z.object({ slug: customExerciseSlugSchema, archived: z.boolean() });
