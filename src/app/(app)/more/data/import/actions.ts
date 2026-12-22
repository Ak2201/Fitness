"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { getUserTimeZone } from "@/lib/time/server";
import { buildImportRows, existingKey, type ImportCounts } from "@/lib/workouts/csvImport";
import { normaliseExerciseName } from "@/lib/workouts/csvImportMatch";
import { customSlug, patternForMuscle } from "@/lib/workouts/custom";
import { asTrackingType, type TrackingType } from "@/lib/workouts/tracking";
import { importBatchSchema, importCustomExercisesSchema, undoImportSchema } from "@/lib/validation/workoutImport";

type Fail = { ok: false; error: string };

function revalidateWorkouts() {
  revalidatePath("/workout", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/progress");
  revalidatePath("/activity");
  revalidatePath("/more/data/import");
}

/**
 * Creates the custom exercises the user chose for unmatched names, before any workouts are sent. An existing
 * custom exercise with the same name and tracking type is reused, so running an import twice adds none twice.
 * Returns the slug for each name as given.
 */
export async function createImportExercises(input: unknown): Promise<{ ok: true; slugs: Record<string, string> } | Fail> {
  const parsed = importCustomExercisesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Some new exercises need a name of 2 to 80 characters." };
  const { supabase, userId } = await requireUser();

  const { data: mine, error } = await supabase.from("exercises").select("slug, name, tracking_type").eq("user_id", userId).is("archived_at", null);
  if (error) {
    logFailure("import", "listCustom", error);
    return { ok: false, error: "Couldn't prepare your exercises. Please try again." };
  }
  const existing = new Map((mine ?? []).map((e) => [`${normaliseExerciseName(e.name)}|${e.tracking_type}`, e.slug]));
  const slugs: Record<string, string> = {};
  const rows = [];
  for (const v of parsed.data.exercises) {
    const key = `${normaliseExerciseName(v.name)}|${v.trackingType}`;
    let slug = existing.get(key);
    if (!slug) {
      slug = customSlug(() => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32);
      existing.set(key, slug);
      rows.push({
        slug,
        name: v.name,
        primary_muscle: v.primaryMuscle,
        equipment: v.equipment,
        mechanic: v.mechanic,
        pattern: patternForMuscle(v.primaryMuscle, v.mechanic),
        level: "beginner",
        tracking_type: v.trackingType,
        instructions: [],
        user_id: userId,
      });
    }
    slugs[v.name] = slug;
  }
  if (rows.length) {
    const { error: insertError } = await supabase.from("exercises").insert(rows);
    if (insertError) {
      logFailure("import", "createCustom", insertError);
      return { ok: false, error: "Couldn't create your new exercises. Please try again." };
    }
  }
  return { ok: true, slugs };
}

/**
 * Imports one batch (at most 100 workouts) as finished workouts tagged with the import's batch id. Everything
 * is re-checked here: exercises must be ones you can see, set values must fit each exercise's tracking type in
 * the database, dates come from the start time in your zone, and workouts already in your history are skipped.
 */
export async function importWorkoutBatch(input: unknown): Promise<({ ok: true } & ImportCounts) | Fail> {
  const parsed = importBatchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Some workouts in this file couldn't be read. Nothing from this part was saved." };
  const { supabase, userId } = await requireUser();
  const { batchId, workouts } = parsed.data;

  const slugs = [...new Set(workouts.flatMap((w) => w.exercises.map((e) => e.slug)))];
  const { data: exercises, error: exError } = await supabase.from("exercises").select("slug, tracking_type").in("slug", slugs);
  if (exError) return failed("exercises", exError);
  const types = new Map<string, TrackingType>((exercises ?? []).map((e) => [e.slug, asTrackingType(e.tracking_type)]));

  const starts = [...new Set(workouts.map((w) => new Date(w.startedAt).toISOString()))];
  const { data: already, error: existingError } = await supabase
    .from("workout_logs")
    .select("id, started_at, name, import_batch")
    .eq("user_id", userId)
    .in("started_at", starts);
  if (existingError) return failed("existing", existingError);
  // A retry of this same import replaces what it saved before (a part may have stopped half-way); anything else
  // already in your history is left alone and skipped.
  const retried = (already ?? []).filter((w) => w.import_batch === batchId).map((w) => w.id);
  if (retried.length) {
    const { error } = await supabase.from("workout_logs").delete().eq("user_id", userId).eq("import_batch", batchId).in("id", retried);
    if (error) return failed("replace", error);
  }
  const existing = new Set((already ?? []).filter((w) => w.import_batch !== batchId).map((w) => existingKey(w.started_at, w.name)));

  const rows = buildImportRows(workouts, {
    userId,
    batchId,
    timeZone: await getUserTimeZone(),
    now: new Date(),
    types,
    existing,
    newId: () => crypto.randomUUID(),
  });
  if (rows.logs.length === 0) return { ok: true, ...rows.counts };

  const ids = rows.logs.map((l) => l.id);
  // Marked as imported so the FitPlan Sync Shortcut never saves them to Apple Health (Phase 16).
  const logs = await supabase.from("workout_logs").insert(rows.logs.map((l) => ({ ...l, logged_from: "import" as const })));
  if (logs.error) return failed("logs", logs.error);
  // No transaction across calls: if a later insert fails, remove this batch's workouts (their rows cascade).
  const undo = async () => {
    const { error } = await supabase.from("workout_logs").delete().eq("user_id", userId).in("id", ids);
    if (error) logFailure("import", "rollback", error);
  };
  const ex = await supabase.from("workout_exercises").insert(rows.exercises);
  if (ex.error) {
    await undo();
    return failed("exercisesInsert", ex.error);
  }
  const sets = await supabase.from("workout_sets").insert(rows.sets);
  if (sets.error) {
    await undo();
    return failed("sets", sets.error);
  }
  revalidateWorkouts();
  return { ok: true, ...rows.counts };
}

/** Deletes every workout of one import (their exercises and sets go with them). Custom exercises stay. */
export async function undoImport(input: unknown): Promise<{ ok: true; deleted: number } | Fail> {
  const parsed = undoImportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That import couldn't be found." };
  const { supabase, userId } = await requireUser();
  const { error, count } = await supabase.from("workout_logs").delete({ count: "exact" }).eq("user_id", userId).eq("import_batch", parsed.data.batchId);
  if (error) {
    logFailure("import", "undo", error);
    return { ok: false, error: "Couldn't undo that import. Please try again." };
  }
  revalidateWorkouts();
  return { ok: true, deleted: count ?? 0 };
}

function failed(step: string, e: unknown): Fail {
  logFailure("import", step, e);
  return { ok: false, error: "Couldn't save these workouts. Nothing from this part was saved. Please try again." };
}
