"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { MEASUREMENT_SITES } from "@/lib/progress/measurements";
import { getUserToday } from "@/lib/time/server";
import { makeMeasurementsSchema, makePhotoSchema } from "@/lib/validation/body";

const PHOTO_BUCKET = "progress-photos";
export type ActionResult = { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> };

function invalid(issues: { path: PropertyKey[]; message: string }[]): ActionResult {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
  return { ok: false, error: "Please check the highlighted fields.", fieldErrors };
}
const failed = (step: string, code?: string): ActionResult => {
  console.error(`[body] ${step} failed`, code ?? "unknown"); // never the values
  return { ok: false, error: "Couldn't save that. Please try again." };
};

/** Saves the day's measurements. Only the sites you filled in are written; others keep their value. */
export async function saveMeasurements(input: unknown): Promise<ActionResult> {
  const parsed = makeMeasurementsSchema(await getUserToday()).safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { supabase, userId } = await requireUser();
  const v = parsed.data;
  const row: Record<string, unknown> = { user_id: userId, measured_on: v.date };
  for (const s of MEASUREMENT_SITES) if (v[s] !== null) row[`${s}_cm`] = v[s];
  const { error } = await supabase.from("body_measurements").upsert(row as never, { onConflict: "user_id,measured_on" });
  return error ? failed("saveMeasurements", error.code) : { ok: true };
}

export async function deleteMeasurement(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Unknown entry." };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("body_measurements").delete().eq("id", parsed.data.id);
  return error ? failed("deleteMeasurement", error.code) : { ok: true };
}

/** Records a photo the browser uploaded to the user's own folder, after checking the file is really there. */
export async function recordPhoto(input: unknown): Promise<ActionResult> {
  const parsed = makePhotoSchema(await getUserToday()).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That photo couldn't be saved." };
  const { supabase, userId } = await requireUser();
  const v = parsed.data;
  const [folder, file] = v.path.split("/");
  if (folder !== userId) return { ok: false, error: "That photo couldn't be saved." };

  const { data: found, error: listError } = await supabase.storage.from(PHOTO_BUCKET).list(folder, { search: file, limit: 1 });
  if (listError) return failed("recordPhoto.list", listError.name);
  if (!found?.some((f) => f.name === file)) return { ok: false, error: "The upload didn't finish. Please try again." };

  const { error } = await supabase
    .from("progress_photos")
    .insert({ user_id: userId, taken_on: v.takenOn, pose: v.pose, storage_path: v.path, width: v.width, height: v.height });
  return error ? failed("recordPhoto", error.code) : { ok: true };
}

/** Deletes the file and its record. */
export async function deletePhoto(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Unknown photo." };
  const { supabase } = await requireUser();
  const { data: photo } = await supabase.from("progress_photos").select("storage_path").eq("id", parsed.data.id).maybeSingle();
  if (!photo) return { ok: false, error: "That photo is already gone." };
  const { error: fileError } = await supabase.storage.from(PHOTO_BUCKET).remove([photo.storage_path]);
  if (fileError) return failed("deletePhoto.file", fileError.name);
  const { error } = await supabase.from("progress_photos").delete().eq("id", parsed.data.id);
  return error ? failed("deletePhoto", error.code) : { ok: true };
}
