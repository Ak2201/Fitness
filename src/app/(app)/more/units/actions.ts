"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { unitsSchema } from "@/lib/validation/units";

export type ActionResult = { ok: true } | { ok: false; error: string };

/** Saves the units workout screens (and body measurements) show and accept. Stored values stay in kg and metres. */
export async function saveUnits(input: unknown): Promise<ActionResult> {
  const parsed = unitsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please choose your units." };
  const { supabase, userId } = await requireUser();
  const { error } = await supabase
    .from("profiles")
    .update({
      weight_unit: parsed.data.weightUnit,
      distance_unit: parsed.data.distanceUnit,
      ...(parsed.data.lengthUnit ? { length_unit: parsed.data.lengthUnit } : {}),
    })
    .eq("id", userId);
  if (error) {
    logFailure("units", "save", error);
    return { ok: false, error: "Couldn't save that. Please try again." };
  }
  revalidatePath("/workout", "layout");
  revalidatePath("/progress", "layout");
  return { ok: true };
}
