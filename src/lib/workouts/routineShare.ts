import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { EXERCISES_BY_SLUG, type Equipment, type Muscle } from "@/lib/training/library";
import { SHARE_TOKEN } from "@/lib/validation/routineShare";
import { parseRoutineSets, type RoutineExercise, type RoutineSet } from "./routines";
import type { TrackingType } from "./tracking";

/**
 * Share a routine by link. The link carries "fr_" + 32 random bytes (base64url); only its SHA-256 hash is
 * stored (routine_shares), so the link can be shown once and a database leak reveals no working links.
 * Anyone with the link reads the routine's structure (no weights or notes) through shared_routine(hash). Saving a copy maps the owner's custom
 * exercises to the saver's own (same name) or new custom exercises. Server-only (node:crypto).
 */

export const isShareToken = (token: unknown): token is string => typeof token === "string" && SHARE_TOKEN.test(token);
export const hashShareToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const sharePath = (token: string) => `/r/${token}`;

export function generateShareToken(bytes: Buffer = randomBytes(32)): { token: string; hash: string } {
  const token = `fr_${bytes.toString("base64url")}`;
  return { token, hash: hashShareToken(token) };
}

export interface SharedExercise {
  exerciseSlug: string;
  exerciseName: string;
  isCustom: boolean;
  supersetGroup: number | null;
  restSeconds: number;
  notes: string | null;
  sets: RoutineSet[];
}
export interface SharedRoutine {
  name: string;
  notes: string | null;
  exercises: SharedExercise[];
}

const sharedSchema = z.object({
  name: z.string().trim().min(1).max(60),
  notes: z.string().max(500).nullable().optional(),
  exercises: z
    .array(
      z.object({
        exerciseSlug: z.string().min(1).max(80),
        exerciseName: z.string().min(1).max(80),
        isCustom: z.boolean(),
        supersetGroup: z.number().int().min(1).max(15).nullable().optional(),
        restSeconds: z.number().int().min(0).max(600).nullable().optional(),
        notes: z.string().max(300).nullable().optional(),
        sets: z.unknown(),
      }),
    )
    .max(30),
});

/**
 * shared_routine() output → a typed routine, or null when the link is unknown/revoked or the data is malformed.
 * A shared routine is its structure only: exercises, set types, reps or rep ranges, times, distances and rest.
 * Weights and notes are personal, so they are dropped here (neither shown on the public page nor copied).
 */
export function parseSharedRoutine(raw: unknown): SharedRoutine | null {
  const p = sharedSchema.safeParse(raw);
  if (!p.success) return null;
  return {
    name: p.data.name,
    notes: null,
    exercises: p.data.exercises.map((e) => ({
      exerciseSlug: e.exerciseSlug,
      exerciseName: e.exerciseName,
      isCustom: e.isCustom,
      supersetGroup: e.supersetGroup ?? null,
      restSeconds: e.restSeconds ?? 90,
      notes: null,
      sets: parseRoutineSets(e.sets).map((s) => ({ ...s, weightKg: null })),
    })),
  };
}

/**
 * The link doesn't say how a custom exercise is measured, so it is read from the sets: distance and time →
 * a distance cardio exercise, distance alone → a loaded carry, time alone → a timed hold, else weight × reps.
 */
export function inferTrackingType(sets: readonly RoutineSet[]): TrackingType {
  const has = (k: keyof RoutineSet) => sets.some((s) => s[k] !== null);
  if (has("distanceM")) return has("durationSeconds") ? "distance_duration" : "weight_distance";
  if (has("durationSeconds") && !has("reps") && !has("repMin")) return "duration";
  return "weight_reps";
}

/** Library exercises use the library's type; custom ones are inferred from their sets. */
export function sharedTrackingType(e: Pick<SharedExercise, "exerciseSlug" | "isCustom" | "sets">): TrackingType {
  const lib = e.isCustom ? undefined : EXERCISES_BY_SLUG.get(e.exerciseSlug);
  return lib?.trackingType ?? inferTrackingType(e.sets);
}

export const normalizeExerciseName = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

const MUSCLE_WORDS: [RegExp, Muscle][] = [
  [/leg curl|hamstring|nordic|good morning|deadlift|rdl/, "hamstrings"],
  [/calf|calves/, "calves"],
  [/hip thrust|glute|bridge|kickback|abduct/, "glutes"],
  [/squat|lunge|leg press|leg extension|step.?up|quad/, "quads"],
  [/curl|bicep/, "biceps"],
  [/tricep|pushdown|skull|extension|dip/, "triceps"],
  [/pulldown|pull.?up|chin.?up|lat\b|lats/, "lats"],
  [/row|back/, "back"],
  [/shrug|trap/, "traps"],
  [/rear delt|face pull|reverse fly/, "rear_delts"],
  [/shoulder|overhead|military|lateral|delt|arnold/, "shoulders"],
  [/bench|chest|fly|flye|push.?up|pec/, "chest"],
  [/crunch|plank|\bab|abs|core|sit.?up|hollow|leg raise|knee raise/, "abs"],
  [/run|bike|cycle|cycling|rower|rowing|walk|swim|elliptical|stair|cardio|sprint|jog/, "cardio"],
  [/carry|grip|wrist|forearm/, "forearms"],
];
const EQUIPMENT_WORDS: [RegExp, Equipment][] = [
  [/smith/, "smith_machine"],
  [/trap.?bar|hex bar/, "trap_bar"],
  [/barbell|\bbb\b/, "barbell"],
  [/dumbbell|\bdb\b/, "dumbbell"],
  [/kettlebell|\bkb\b/, "kettlebell"],
  [/cable|rope/, "cable"],
  [/machine|press machine|pec deck|leg press|pulldown/, "machine"],
];
const ISOLATION = /curl|extension|raise|fly|flye|kickback|pushdown|crunch|plank|abduct|pec deck|shrug/;

/**
 * Details a new custom exercise needs that the link doesn't carry (muscle, equipment, compound/isolation):
 * a best guess from its name, with safe fallbacks. The saver can change them afterwards.
 */
export function guessCustomDetails(name: string, type: TrackingType): { primaryMuscle: Muscle; equipment: Equipment; mechanic: "compound" | "isolation" } {
  const n = normalizeExerciseName(name);
  const fallbackMuscle: Muscle = type === "distance_duration" ? "cardio" : type === "duration" ? "abs" : type === "weight_distance" ? "forearms" : "chest";
  const primaryMuscle = MUSCLE_WORDS.find(([re]) => re.test(n))?.[1] ?? fallbackMuscle;
  const bodyweightType = type === "duration" || type === "distance_duration" || type === "bodyweight_reps";
  const equipment = EQUIPMENT_WORDS.find(([re]) => re.test(n))?.[1] ?? (bodyweightType ? "bodyweight" : "dumbbell");
  const mechanic = ISOLATION.test(n) ? "isolation" : "compound";
  return { primaryMuscle, equipment, mechanic };
}

export interface SaverCustom {
  slug: string;
  name: string;
  trackingType: TrackingType;
}
export interface NewCustom {
  name: string;
  trackingType: TrackingType;
  primaryMuscle: Muscle;
  equipment: Equipment;
  mechanic: "compound" | "isolation";
}
export interface CopyPlan {
  /** Custom exercises to create for the saver (one per distinct name). */
  create: NewCustom[];
  /** Owner's custom slug → the saver's slug (string) or the index of an exercise in `create` (number). */
  mapping: Map<string, string | number>;
}

/**
 * How the owner's custom exercises become the saver's: a custom exercise of the saver with the same name
 * (same tracking type preferred) is reused; otherwise one new custom exercise per distinct name is created.
 * Library exercises are shared by everyone and need no mapping.
 */
export function planSharedCopy(shared: SharedRoutine, saverCustoms: readonly SaverCustom[]): CopyPlan {
  const create: NewCustom[] = [];
  const created = new Map<string, number>();
  const mapping = new Map<string, string | number>();
  for (const e of shared.exercises) {
    if (!e.isCustom || mapping.has(e.exerciseSlug)) continue;
    const type = sharedTrackingType(e);
    const key = normalizeExerciseName(e.exerciseName);
    const same = saverCustoms.filter((c) => normalizeExerciseName(c.name) === key);
    const mine = same.find((c) => c.trackingType === type) ?? same[0];
    if (mine) {
      mapping.set(e.exerciseSlug, mine.slug);
      continue;
    }
    if (!created.has(key)) {
      created.set(key, create.length);
      const name = e.exerciseName.trim().replace(/\s+/g, " ");
      create.push({ name: name.length >= 2 ? name : `${name} exercise`, trackingType: type, ...guessCustomDetails(name, type) });
    }
    mapping.set(e.exerciseSlug, created.get(key)!);
  }
  return { create, mapping };
}

/** The plan's mapping with the slugs of the custom exercises just created filled in. */
export function resolveMapping(plan: CopyPlan, createdSlugs: readonly string[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const [owner, target] of plan.mapping) {
    const slug = typeof target === "number" ? createdSlugs[target] : target;
    if (slug) out.set(owner, slug);
  }
  return out;
}

/**
 * The saver's copy: custom exercises swapped for the saver's slugs (an exercise without a slug is left out),
 * and an exercise that ends up in the routine twice (two customs with one name) kept only once.
 */
export function buildCopiedRoutine(shared: SharedRoutine, slugs: ReadonlyMap<string, string>): { name: string; notes: string | null; exercises: RoutineExercise[] } {
  const seen = new Set<string>();
  const exercises: RoutineExercise[] = [];
  for (const e of shared.exercises) {
    const slug = e.isCustom ? slugs.get(e.exerciseSlug) : e.exerciseSlug;
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    exercises.push({ exerciseSlug: slug, supersetGroup: e.supersetGroup, restSeconds: e.restSeconds, notes: e.notes, sets: e.sets.slice(0, 20) });
  }
  return { name: shared.name, notes: shared.notes, exercises };
}
