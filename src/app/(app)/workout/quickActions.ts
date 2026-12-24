"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { quickPreview, type QuickPreview } from "@/lib/training/quick";
import { quickChoicesSchema } from "@/lib/training/quickChoices";
import { getUserToday } from "@/lib/time/server";
import { buildQuickFor } from "@/lib/workouts/quick.server";
import { startWorkoutFor } from "@/lib/workouts/service.server";

export type QuickPreviewResult = { ok: true; preview: QuickPreview } | { ok: false; error: string };
export type QuickStartResult = { ok: false; error: string };

const INVALID = "Please check your choices.";

/** The quick workout these choices give right now (Phase 19). Built on the server; nothing is saved. */
export async function previewQuickWorkout(input: unknown): Promise<QuickPreviewResult> {
  const parsed = quickChoicesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? INVALID };
  const { supabase, userId } = await requireUser();
  return { ok: true, preview: quickPreview(await buildQuickFor(supabase, userId, parsed.data)) };
}

/**
 * Starts the quick workout: rebuilt here from the validated choices (the same as the preview), then opened through the
 * normal start path, so every set's target comes from overload history. No session or routine: the plan queue stays
 * as it is. Goes to the logger (or to the workout already in progress).
 */
export async function startQuickWorkout(input: unknown): Promise<QuickStartResult> {
  const parsed = quickChoicesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? INVALID };
  const { supabase, userId } = await requireUser();
  const built = await buildQuickFor(supabase, userId, parsed.data);
  const started = await startWorkoutFor(
    { supabase, userId, today: await getUserToday() },
    { kind: "quick", name: built.title, planned: built.planned, finisher: built.finisher },
  );
  if (!started.ok) return { ok: false, error: started.error };
  redirect(`/workout/log/${started.id}`);
}
