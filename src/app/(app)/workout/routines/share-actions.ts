"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { routineShareSchema, shareTokenSchema } from "@/lib/validation/routineShare";
import { customSlug, patternForMuscle } from "@/lib/workouts/custom";
import { createRoutine } from "@/lib/workouts/routineSave.server";
import { buildCopiedRoutine, generateShareToken, hashShareToken, parseSharedRoutine, planSharedCopy, resolveMapping, sharePath } from "@/lib/workouts/routineShare";
import { asTrackingType } from "@/lib/workouts/tracking";

export type ShareActionResult = { ok: true; path: string } | { ok: false; error: string };
export type CopyActionResult = { ok: true; id: string } | { ok: false; error: string };

const TRY_AGAIN = "Couldn't do that. Please try again.";
const GONE = "This link no longer works. Ask for a new one.";

/**
 * Turns on sharing for a routine (or replaces its link): a new token is made here, only its hash is stored,
 * and the link is returned once. Any older link for the routine stops working.
 */
export async function createRoutineShare(input: unknown): Promise<ShareActionResult> {
  const parsed = routineShareSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That routine no longer exists." };
  const { supabase } = await requireUser();
  const { data: routine } = await supabase.from("routines").select("id").eq("id", parsed.data.routineId).maybeSingle();
  if (!routine) return { ok: false, error: "That routine no longer exists." };
  const old = await supabase.from("routine_shares").delete().eq("routine_id", routine.id);
  if (old.error) {
    logFailure("routineShare", "replace", { code: old.error.code });
    return { ok: false, error: TRY_AGAIN };
  }
  const { token, hash } = generateShareToken();
  const { error } = await supabase.from("routine_shares").insert({ routine_id: routine.id, token_hash: hash });
  if (error) {
    logFailure("routineShare", "create", { code: error.code });
    return { ok: false, error: TRY_AGAIN };
  }
  return { ok: true, path: sharePath(token) };
}

/** Stops sharing: every link for the routine stops working at once. */
export async function stopRoutineShare(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = routineShareSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That routine no longer exists." };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("routine_shares").delete().eq("routine_id", parsed.data.routineId);
  if (error) {
    logFailure("routineShare", "stop", { code: error.code });
    return { ok: false, error: TRY_AGAIN };
  }
  return { ok: true };
}

/**
 * Saves a shared routine into the signed-in user's routines. The routine is read again here from the token
 * (never from the client). The owner's custom exercises become the saver's own custom exercise with the same
 * name, or a new custom exercise.
 */
export async function saveSharedRoutine(input: unknown): Promise<CopyActionResult> {
  const parsed = shareTokenSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: GONE };
  const { supabase, userId } = await requireUser();
  const { data, error } = await supabase.rpc("shared_routine", { p_token_hash: hashShareToken(parsed.data.token) });
  if (error) {
    logFailure("routineShare", "read", { code: error.code });
    return { ok: false, error: TRY_AGAIN };
  }
  const shared = parseSharedRoutine(data);
  if (!shared || shared.exercises.length === 0) return { ok: false, error: GONE };

  let plan = planSharedCopy(shared, []);
  if (plan.mapping.size > 0) {
    const { data: mine, error: mineError } = await supabase.from("exercises").select("slug, name, tracking_type").eq("user_id", userId).is("archived_at", null);
    if (mineError) {
      logFailure("routineShare", "customs", { code: mineError.code });
      return { ok: false, error: TRY_AGAIN };
    }
    plan = planSharedCopy(
      shared,
      (mine ?? []).map((c) => ({ slug: c.slug, name: c.name, trackingType: asTrackingType(c.tracking_type) })),
    );
  }

  const createdSlugs = plan.create.map(() => customSlug(() => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32));
  if (plan.create.length > 0) {
    const { error: insertError } = await supabase.from("exercises").insert(
      plan.create.map((c, i) => ({
        slug: createdSlugs[i],
        name: c.name,
        primary_muscle: c.primaryMuscle,
        equipment: c.equipment,
        mechanic: c.mechanic,
        pattern: patternForMuscle(c.primaryMuscle, c.mechanic),
        level: "beginner",
        tracking_type: c.trackingType,
        instructions: [],
        user_id: userId,
      })),
    );
    if (insertError) {
      logFailure("routineShare", "createCustoms", { code: insertError.code });
      return { ok: false, error: TRY_AGAIN };
    }
  }

  const copy = buildCopiedRoutine(shared, resolveMapping(plan, createdSlugs));
  const saved = await createRoutine(supabase, { ...copy, folderId: null }, new Map(plan.create.map((c, i) => [createdSlugs[i], c.trackingType])));
  if (!saved.ok) {
    logFailure("routineShare", "save", { code: saved.code });
    return { ok: false, error: TRY_AGAIN };
  }
  revalidatePath("/workout");
  return { ok: true, id: saved.id };
}
