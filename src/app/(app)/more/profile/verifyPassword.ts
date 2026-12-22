import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "@/lib/supabase/env";

/**
 * Checks the current password with a throwaway Supabase client (nothing stored, this browser's session untouched),
 * then ends that extra session straight away (scope "local": only the throwaway one, never your other devices).
 * "wrong" only when Supabase says the credentials are wrong; anything else (offline, rate limit) is "error".
 * The password is never logged or kept.
 */
export type PasswordCheck = "ok" | "wrong" | "error";

export async function verifyCurrentPassword(email: string, password: string): Promise<PasswordCheck> {
  const { url, key } = supabaseEnv();
  const auth = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "fitplan-password-check" },
  });
  try {
    const { data, error } = await auth.auth.signInWithPassword({ email, password });
    if (error) return error.code === "invalid_credentials" ? "wrong" : "error";
    if (!data.session) return "error";
  } catch {
    return "error";
  }
  await auth.auth.signOut({ scope: "local" }).catch(() => undefined);
  return "ok";
}
