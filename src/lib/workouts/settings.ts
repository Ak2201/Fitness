import { z } from "zod";
import { equipmentInputSchema, parseEquipment, type EquipmentItem } from "@/lib/training/equipment";
import { PLATE_SETS } from "./plates";
import { DEFAULT_WARMUP_STEPS } from "./warmup";

/**
 * Workout settings (More → Workout settings), stored in profiles.workout_settings. Every field has a default, so an
 * empty or partly filled object always parses; unknown or bad values fall back to the default instead of failing.
 * Weights for plates and bars are in the unit they are listed for (kg list in kg, lb list in lb).
 */
const plateList = z.array(z.number().positive().max(100)).min(1).max(12);
const bars = z.array(z.number().nonnegative().max(100)).min(1).max(6);

export const workoutSettingsSchema = z.object({
  /** Rest after a set when the exercise has no rest of its own. */
  defaultRestSeconds: z.number().int().min(0).max(600).catch(90).default(90),
  /** Rest after a warm-up set; null = the normal rest. */
  warmupRestSeconds: z.number().int().min(0).max(600).nullable().catch(null).default(null),
  /** Rest after a drop set; Hevy-style default is none (go straight into the drop). */
  restAfterDropSet: z.boolean().catch(false).default(false),
  sound: z.boolean().catch(true).default(true),
  vibration: z.boolean().catch(true).default(true),
  showRpe: z.boolean().catch(false).default(false),
  /** Keep the screen on during a live workout (Screen Wake Lock where the browser supports it). */
  keepScreenOn: z.boolean().catch(true).default(true),
  firstDayOfWeek: z.enum(["mon", "sun"]).catch("mon").default("mon"),
  /** Where the "Previous" column comes from: the last time you did the exercise anywhere, or in the same routine. */
  previousFrom: z.enum(["any", "routine"]).catch("any").default("any"),
  /** Jump to the next exercise after logging a set in a superset. */
  supersetAutoScroll: z.boolean().catch(true).default(true),
  /** Push notification when rest ends while the phone is locked or the app is in the background (Phase 16). */
  restAlertPush: z.boolean().catch(false).default(false),
  /** Number entry in the logger: the phone's keyboard or the app's own keypad with plate steps (Phase 16). */
  keypad: z.enum(["system", "app"]).catch("system").default("system"),
  /** Exercises to avoid (slugs): left out of suggestions and swaps, marked in pickers (Phase 16). */
  avoidExercises: z.array(z.string().regex(/^[a-z0-9-]{1,80}$/)).max(50).catch([]).default([]),
  /** Where you train and what's there (Phase 19); missing or damaged → big gym with everything (nothing filtered). */
  equipment: z.unknown().optional().transform(parseEquipment),
  plates: z
    .object({
      kg: plateList.catch([...PLATE_SETS.kg.plates]).default([...PLATE_SETS.kg.plates]),
      lb: plateList.catch([...PLATE_SETS.lb.plates]).default([...PLATE_SETS.lb.plates]),
    })
    .catch({ kg: [...PLATE_SETS.kg.plates], lb: [...PLATE_SETS.lb.plates] })
    .default({ kg: [...PLATE_SETS.kg.plates], lb: [...PLATE_SETS.lb.plates] }),
  bars: z
    .object({
      kg: bars.catch([...PLATE_SETS.kg.bars]).default([...PLATE_SETS.kg.bars]),
      lb: bars.catch([...PLATE_SETS.lb.bars]).default([...PLATE_SETS.lb.bars]),
    })
    .catch({ kg: [...PLATE_SETS.kg.bars], lb: [...PLATE_SETS.lb.bars] })
    .default({ kg: [...PLATE_SETS.kg.bars], lb: [...PLATE_SETS.lb.bars] }),
  warmupSteps: z
    .array(z.object({ percent: z.number().int().min(0).max(95), reps: z.number().int().min(1).max(30) }))
    .min(1)
    .max(6)
    .catch(DEFAULT_WARMUP_STEPS.map((s) => ({ ...s })))
    .default(DEFAULT_WARMUP_STEPS.map((s) => ({ ...s }))),
});

export type WorkoutSettings = z.infer<typeof workoutSettingsSchema>;

/** Whatever is stored (null, partial, old or damaged) → complete settings. */
export function parseWorkoutSettings(raw: unknown): WorkoutSettings {
  const r = workoutSettingsSchema.safeParse(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {});
  return r.success ? r.data : workoutSettingsSchema.parse({});
}

export const DEFAULT_WORKOUT_SETTINGS: WorkoutSettings = parseWorkoutSettings({});

/** Strict check for a save from the settings screen (rejects bad values instead of replacing them). */
export const workoutSettingsInputSchema = z.object({
  defaultRestSeconds: z.number().int().min(0, "Rest can't be negative").max(600, "Up to 10 minutes"),
  warmupRestSeconds: z.number().int().min(0).max(600).nullable(),
  restAfterDropSet: z.boolean(),
  sound: z.boolean(),
  vibration: z.boolean(),
  showRpe: z.boolean(),
  keepScreenOn: z.boolean(),
  firstDayOfWeek: z.enum(["mon", "sun"]),
  previousFrom: z.enum(["any", "routine"]),
  supersetAutoScroll: z.boolean(),
  restAlertPush: z.boolean(),
  keypad: z.enum(["system", "app"]),
  avoidExercises: z.array(z.string().regex(/^[a-z0-9-]{1,80}$/)).max(50, "Up to 50 exercises"),
  equipment: equipmentInputSchema,
  plates: z.object({ kg: plateList, lb: plateList }),
  bars: z.object({ kg: bars, lb: bars }),
  warmupSteps: z
    .array(z.object({ percent: z.number().int().min(0).max(95), reps: z.number().int().min(1).max(30) }))
    .min(1, "Keep at least one warm-up step")
    .max(6, "Up to 6 warm-up steps"),
});

/** What the plan builder takes from workout settings: exercises to avoid (Phase 16) and your equipment (Phase 19). */
export function programPrefs(settings: Pick<WorkoutSettings, "avoidExercises" | "equipment">): { avoid: string[]; equipment: EquipmentItem[] } {
  return { avoid: [...settings.avoidExercises], equipment: [...settings.equipment.items] };
}

/** Rest to start after logging a set, from its type and the exercise's own rests (null/undefined = not set). */
export function restAfterSet(
  setType: "warmup" | "normal" | "drop" | "failure",
  exercise: { restSeconds?: number | null; warmupRestSeconds?: number | null },
  settings: Pick<WorkoutSettings, "defaultRestSeconds" | "warmupRestSeconds" | "restAfterDropSet">,
  nextSetType?: "warmup" | "normal" | "drop" | "failure" | null,
): number {
  // Going straight into a drop set: no rest unless the setting says so.
  if (nextSetType === "drop" && !settings.restAfterDropSet) return 0;
  const normal = exercise.restSeconds ?? settings.defaultRestSeconds;
  if (setType === "warmup") return exercise.warmupRestSeconds ?? settings.warmupRestSeconds ?? normal;
  return normal;
}
