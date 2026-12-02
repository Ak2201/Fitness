import { z } from "zod";
import { exerciseSlugSchema, saveSetSchema } from "./workout";

/** Apple Watch: what the watch sends, and what the More → Apple Watch screen sends. */

const deviceName = z.string().trim().min(1).max(40);

export const watchPairSchema = z.object({
  code: z.string().trim().min(8, "Enter the 8-character code").max(20, "That code is too long"),
  deviceName: deviceName.optional(),
});

export const watchRefreshSchema = z.object({ refreshToken: z.string().min(8).max(512) });

export const watchStartSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("session"), id: z.uuid() }),
  z.object({ kind: z.literal("routine"), id: z.uuid() }),
  z.object({ kind: z.literal("empty") }),
]);

/** One set from the watch: the workout comes from the URL; weight in kg, distance in metres. */
export const watchSetSchema = saveSetSchema.omit({ workoutId: true }).extend({ rpe: saveSetSchema.shape.rpe.default(null) });
export const watchDeleteSetSchema = z.object({ exerciseSlug: exerciseSlugSchema, setNumber: z.number().int().min(1).max(20) });
export const watchFinishSchema = z.object({ notes: z.string().trim().max(500).optional() });

/** "Log next set" from a watch Shortcut: the set it showed (so it's never logged twice) and optionally changed reps. */
/** Shortcuts send every value as text, and an empty one when nothing was entered. */
const blankToUndefined = (v: unknown) => (v === "" || v === null ? undefined : typeof v === "string" ? v.trim() : v);
export const watchLogNextSchema = z
  .object({
    exerciseSlug: z.preprocess(blankToUndefined, exerciseSlugSchema.optional()),
    setNumber: z.preprocess(blankToUndefined, z.coerce.number().int().min(1).max(20).optional()),
    reps: z.preprocess(blankToUndefined, z.coerce.number({ error: "Reps must be a number" }).int("Whole reps only").min(0).max(100, "That's over 100 reps").optional()),
  })
  .refine((v) => (v.exerciseSlug === undefined) === (v.setNumber === undefined), "Send both the exercise and the set number, or neither.");

/** From the phone: a new watch Shortcut key, made from the separate session it just opened. */
export const createShortcutKeySchema = z.object({
  accessToken: z.string().min(20).max(4096),
  refreshToken: z.string().min(8).max(512),
  timezone: z.string().max(64).nullable(),
});

/** From the phone: the separate session it just opened for the watch, to hand over with a code. */
export const createPairingSchema = z.object({
  accessToken: z.string().min(20).max(4096),
  refreshToken: z.string().min(8).max(512),
  name: deviceName.default("Apple Watch"),
});
export const watchDeviceIdSchema = z.object({ id: z.uuid() });

export const uuidParam = z.uuid();
