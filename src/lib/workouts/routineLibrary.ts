import { z } from "zod";
import raw from "@/data/routine-library.json";
import { LEVELS, type Level } from "@/lib/training/library";
import { emptyRoutineSet, type RoutineExercise, type RoutineSet } from "./routines";

/**
 * Explore: ready-made programs written by us (src/data/routine-library.json). Each program is a few routines
 * that "Save to my routines" copies into a new folder. Sets carry a rep range (or a time) but no weights, so
 * the first workout has no target and progressive overload takes over from there.
 */

export const PROGRAM_EQUIPMENT = ["gym", "dumbbells", "bodyweight"] as const;
export type ProgramEquipment = (typeof PROGRAM_EQUIPMENT)[number];

export const EQUIPMENT_LABELS: Record<ProgramEquipment, string> = { gym: "Full gym", dumbbells: "Dumbbells", bodyweight: "Bodyweight" };
export const LEVEL_LABELS: Record<Level, string> = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };

const programExerciseSchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    sets: z.number().int().min(1).max(10),
    reps: z.tuple([z.number().int().min(1).max(50), z.number().int().min(1).max(50)]).optional(),
    seconds: z.number().int().min(5).max(7200).optional(),
    rest: z.number().int().min(0).max(600).default(90),
    warmup: z.number().int().min(0).max(4).default(0),
    superset: z.number().int().min(1).max(15).optional(),
  })
  .refine((e) => (e.reps === undefined) !== (e.seconds === undefined), "Give either reps or seconds")
  .refine((e) => !e.reps || e.reps[0] <= e.reps[1], "Rep range is upside down");

const programRoutineSchema = z.object({
  name: z.string().min(1).max(60),
  notes: z.string().max(500).optional(),
  exercises: z.array(programExerciseSchema).min(1).max(30),
});

export const programSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(60),
  name: z.string().min(2).max(40),
  level: z.enum(LEVELS),
  daysPerWeek: z.number().int().min(1).max(7),
  equipment: z.enum(PROGRAM_EQUIPMENT),
  minutes: z.number().int().min(10).max(180),
  description: z.string().min(20).max(400),
  routines: z.array(programRoutineSchema).min(1).max(7),
});
export type LibraryProgram = z.infer<typeof programSchema>;
export type ProgramExercise = z.infer<typeof programExerciseSchema>;

/** The built-in programs, validated at load. */
export const PROGRAMS: readonly LibraryProgram[] = z.array(programSchema).parse(raw);

export const getProgram = (id: string): LibraryProgram | null => PROGRAMS.find((p) => p.id === id) ?? null;

export interface ProgramFilters {
  level: Level | null;
  equipment: ProgramEquipment | null;
  days: number | null;
}
export const NO_FILTERS: ProgramFilters = { level: null, equipment: null, days: null };

export function filterPrograms(programs: readonly LibraryProgram[], f: ProgramFilters): LibraryProgram[] {
  return programs.filter((p) => (!f.level || p.level === f.level) && (!f.equipment || p.equipment === f.equipment) && (!f.days || p.daysPerWeek === f.days));
}

/** The days-per-week values that some program uses, ascending (the "days" filter's choices). */
export function dayOptions(programs: readonly LibraryProgram[]): number[] {
  return [...new Set(programs.map((p) => p.daysPerWeek))].sort((a, b) => a - b);
}

/** One program exercise → the routine's sets: warm-ups first (no values), then working sets with the rep range or time. */
export function programSets(e: ProgramExercise): RoutineSet[] {
  const warmups = Array.from({ length: e.warmup }, () => emptyRoutineSet("warmup"));
  const working = Array.from({ length: e.sets }, () => ({
    ...emptyRoutineSet("normal"),
    repMin: e.reps?.[0] ?? null,
    repMax: e.reps?.[1] ?? null,
    durationSeconds: e.seconds ?? null,
  }));
  return [...warmups, ...working];
}

export interface ProgramRoutine {
  name: string;
  notes: string | null;
  exercises: RoutineExercise[];
}

/** A program's routines in the shape save_routine() takes. */
export function programToRoutines(program: LibraryProgram): ProgramRoutine[] {
  return program.routines.map((r) => ({
    name: r.name,
    notes: r.notes ?? null,
    exercises: r.exercises.map((e) => ({
      exerciseSlug: e.slug,
      supersetGroup: e.superset ?? null,
      restSeconds: e.rest,
      notes: null,
      sets: programSets(e),
    })),
  }));
}

export function programCounts(program: LibraryProgram): { routines: number; exercises: number } {
  return { routines: program.routines.length, exercises: new Set(program.routines.flatMap((r) => r.exercises.map((e) => e.slug))).size };
}
