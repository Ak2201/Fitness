import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "@/lib/supabase/env";

/**
 * Opens a second Supabase session for a watch or a watch Shortcut after you confirm your password, without
 * touching this browser's own session (separate client, nothing stored). Null when the password is wrong.
 */
export async function openSeparateSession(email: string, password: string): Promise<{ accessToken: string; refreshToken: string } | null> {
  const { url, key } = supabaseEnv();
  const auth = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "fitplan-watch-pairing" } });
  const { data, error } = await auth.auth.signInWithPassword({ email, password });
  if (error || !data.session) return null;
  return { accessToken: data.session.access_token, refreshToken: data.session.refresh_token };
}
