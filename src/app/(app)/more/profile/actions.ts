"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { getUserToday } from "@/lib/time/server";
import { bodyDetailsChanged, isUnder18, makeProfileSchema, type ProfileValues } from "@/lib/validation/profile";

export type SaveProfileResult =
  | { ok: true; under18: boolean; bodyChanged: boolean }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * Saves name, date of birth, sex and height on the signed-in user's own profile row (RLS limits it to that row too).
 * Height is converted to cm here; the under-18 flag and "your targets changed" note are worked out here, not trusted
 * from the browser. Errors never repeat the values.
 */
export async function saveProfile(input: unknown): Promise<SaveProfileResult> {
  const today = await getUserToday();
  const parsed = makeProfileSchema(today).safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0] ?? "form")] ??= issue.message;
    return { ok: false, error: "Some details need another look.", fieldErrors };
  }
  const next = parsed.data;
  const { supabase, userId } = await requireUser();

  const { data: current, error: readError } = await supabase
    .from("profiles")
    .select("display_name, date_of_birth, sex, height_cm")
    .eq("id", userId)
    .maybeSingle();
  if (readError || !current) {
    logFailure("profile", "read", readError);
    return { ok: false, error: "Couldn't load your profile. Please try again." };
  }

  // Your plan needs these once they're set, so they can be changed but not emptied.
  const cleared: Record<string, string> = {};
  if (current.date_of_birth !== null && next.dateOfBirth === null) cleared.dateOfBirth = "Your plan needs a date of birth. Enter one.";
  if (current.sex !== null && next.sex === null) cleared.sex = "Your plan needs this. Choose male or female.";
  if (current.height_cm !== null && next.heightCm === null) cleared.height = "Your plan needs your height. Enter it.";
  if (Object.keys(cleared).length > 0) return { ok: false, error: "Some details need another look.", fieldErrors: cleared };

  const { error } = await supabase
    .from("profiles")
    .update({ display_name: next.displayName, date_of_birth: next.dateOfBirth, sex: next.sex, height_cm: next.heightCm })
    .eq("id", userId);
  if (error) {
    logFailure("profile", "save", error);
    return { ok: false, error: "Couldn't save that. Please try again." };
  }

  const before: ProfileValues = {
    displayName: current.display_name,
    dateOfBirth: current.date_of_birth,
    sex: current.sex === "male" || current.sex === "female" ? current.sex : null,
    heightCm: current.height_cm === null ? null : Number(current.height_cm),
  };
  revalidatePath("/more");
  revalidatePath("/more/profile");
  revalidatePath("/dashboard");
  return { ok: true, under18: isUnder18(next.dateOfBirth, today), bodyChanged: bodyDetailsChanged(before, next) };
}

/**
 * After a password change Supabase ends every other session, so a paired Apple Watch and any Watch Shortcut key stop
 * working. Forget them (watch_sign_out also ends their session, in case one survived) so they don't stay listed as if
 * they still worked. Returns how many were removed.
 */
export async function forgetWatchesAfterPasswordChange(): Promise<{ removed: number }> {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("watch_devices").select("id");
  let removed = 0;
  for (const d of data ?? []) {
    const { data: ok, error } = await supabase.rpc("watch_sign_out", { p_device_id: d.id });
    if (error) logFailure("profile", "forget watch", error);
    else if (ok) removed++;
  }
  if (removed) revalidatePath("/more/watch");
  return { removed };
}
