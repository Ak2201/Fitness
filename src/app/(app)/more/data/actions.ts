"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth/session";

const BUCKET = "progress-photos";

/** Short-lived links (5 minutes) to every progress photo, so the browser can zip them itself. */
export async function photoDownloadLinks(): Promise<{ ok: true; files: { name: string; url: string }[] } | { ok: false; error: string }> {
  const { supabase } = await requireUser();
  const { data: photos, error } = await supabase.from("progress_photos").select("taken_on, pose, storage_path").order("taken_on");
  if (error) return { ok: false, error: "Couldn't list your photos." };
  if (!photos?.length) return { ok: true, files: [] };
  const { data: signed, error: signError } = await supabase.storage.from(BUCKET).createSignedUrls(photos.map((p) => p.storage_path), 300);
  if (signError) return { ok: false, error: "Couldn't prepare your photos." };
  const urls = new Map((signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])));
  const seen = new Map<string, number>();
  const files = photos.flatMap((p) => {
    const url = urls.get(p.storage_path);
    if (!url) return [];
    const base = `${p.taken_on}-${p.pose}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return [{ name: `${base}${n > 1 ? `-${n}` : ""}.jpg`, url }];
  });
  return { ok: true, files };
}

/**
 * Deletes the account and everything in it. Photo files first (through Storage), then the account,
 * which removes every row via ON DELETE CASCADE. Needs the word DELETE typed exactly.
 */
export async function deleteAccount(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = z.object({ confirm: z.literal("DELETE") }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Type DELETE in capitals to confirm." };
  const { supabase, userId } = await requireUser();

  // Remove every file in the user's photo folder (pages of 100).
  for (let i = 0; i < 50; i++) {
    const { data: files, error } = await supabase.storage.from(BUCKET).list(userId, { limit: 100 });
    if (error) {
      console.error("[account] list photos failed", error.name);
      return { ok: false, error: "Couldn't delete your photos, so nothing was deleted. Please try again." };
    }
    if (!files?.length) break;
    const { error: removeError } = await supabase.storage.from(BUCKET).remove(files.map((f) => `${userId}/${f.name}`));
    if (removeError) {
      console.error("[account] remove photos failed", removeError.name);
      return { ok: false, error: "Couldn't delete your photos. Please try again." };
    }
  }

  const { error } = await supabase.rpc("delete_my_account");
  if (error) {
    console.error("[account] delete failed", error.code);
    return { ok: false, error: "Couldn't delete your account. Please try again." };
  }
  await supabase.auth.signOut().catch(() => undefined);
  return { ok: true };
}
