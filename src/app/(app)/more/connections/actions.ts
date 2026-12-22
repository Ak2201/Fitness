"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { disconnectStrava, sendWorkoutToStrava, setStravaAutoUpload } from "@/lib/strava/service.server";
import { getUserTimeZone } from "@/lib/time/server";

/** Strava actions. Every number sent to Strava is worked out on the server from the user's rows; the client sends ids only. */
export type StravaActionResult = { ok: true; activityId?: number } | { ok: false; error: string };

const autoUploadSchema = z.object({ on: z.boolean() });
const workoutSchema = z.object({ workoutId: z.uuid() });

export async function setStravaAutoUploadAction(input: unknown): Promise<StravaActionResult> {
  const parsed = autoUploadSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check your input." };
  const { supabase, userId } = await requireUser();
  const r = await setStravaAutoUpload(supabase, userId, parsed.data.on);
  if (!r.ok) return { ok: false, error: r.error };
  revalidatePath("/more/connections");
  return { ok: true };
}

export async function disconnectStravaAction(): Promise<StravaActionResult> {
  const { supabase, userId } = await requireUser();
  const r = await disconnectStrava(supabase, userId);
  if (!r.ok) return { ok: false, error: r.error };
  revalidatePath("/more/connections");
  return { ok: true };
}

export async function sendWorkoutToStravaAction(input: unknown): Promise<StravaActionResult> {
  const parsed = workoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check your input." };
  const { supabase, userId } = await requireUser();
  const r = await sendWorkoutToStrava(supabase, userId, parsed.data.workoutId, await getUserTimeZone());
  if (!r.ok) return { ok: false, error: r.error };
  revalidatePath(`/workout/history/${parsed.data.workoutId}`);
  return { ok: true, activityId: r.activityId };
}
