import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "@/lib/supabase/env";

/**
 * Checks the current password with a throwaway Supabase client (nothing stored, this browser's session untouched),
 * then ends that extra session straight away (scope "local": only the throwaway one, never your other devices).
 * True when the password is right. The password is never logged or kept.
 */
export async function verifyCurrentPassword(email: string, password: string): Promise<boolean> {
  const { url, key } = supabaseEnv();
  const auth = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "fitplan-password-check" },
  });
  const { data, error } = await auth.auth.signInWithPassword({ email, password });
  if (error || !data.session) return false;
  await auth.auth.signOut({ scope: "local" }).catch(() => undefined);
  return true;
}
