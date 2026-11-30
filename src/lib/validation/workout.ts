import { z } from "zod";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";

export const startWorkoutSchema = z.object({ sessionId: z.uuid() });

export const saveSetSchema = z
  .object({
    workoutId: z.uuid(),
    exerciseSlug: z.string().refine((s) => EXERCISES_BY_SLUG.has(s), "Unknown exercise"),
    position: z.number().int().min(1).max(20),
    setNumber: z.number().int().min(1).max(20),
    weightKg: z.number({ error: "Enter a weight" }).min(0, "Weight can't be negative").max(1000, "That's over 1000 kg"),
    reps: z.number({ error: "Enter reps" }).int("Whole reps only").min(0).max(100),
    rpe: z
      .number()
      .min(5, "RPE is 5–10")
      .max(10, "RPE is 5–10")
      .refine((v) => Number.isInteger(v * 2), "Use half steps (e.g. 7.5)")
      .nullable(),
    isWarmup: z.boolean().default(false),
    targetRepMin: z.number().int().min(1).max(50).nullable(),
    targetRepMax: z.number().int().min(1).max(50).nullable(),
  })
  .refine((v) => v.targetRepMin === null || v.targetRepMax === null || v.targetRepMin <= v.targetRepMax, {
    path: ["targetRepMax"],
    message: "Rep range is backwards",
  });
export type SaveSetInput = z.infer<typeof saveSetSchema>;

export const idSchema = z.object({ id: z.uuid() });

export const finishWorkoutSchema = z.object({
  workoutId: z.uuid(),
  notes: z.string().trim().max(500, "Keep notes under 500 characters").optional(),
});
