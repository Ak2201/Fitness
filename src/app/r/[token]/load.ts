import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { logFailure } from "@/lib/log";
import { supabaseEnv } from "@/lib/supabase/env";
import { hashShareToken, isShareToken, parseSharedRoutine, type SharedRoutine } from "@/lib/workouts/routineShare";
import type { Database } from "@/types/database";

export type SharedRoutineState = { state: "ok"; routine: SharedRoutine } | { state: "missing" } | { state: "error" };

/** A client with no session: the public page reads only through shared_routine(), as anon. */
function anonClient(): SupabaseClient<Database> {
  const { url, key } = supabaseEnv();
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

/**
 * Loads a shared routine for /r/[token]. A malformed, unknown or revoked token all read as "missing" (the page
 * says the link no longer works); a database error reads as "error". The token itself is never logged.
 */
export async function loadSharedRoutine(token: string, client: Pick<SupabaseClient<Database>, "rpc"> = anonClient()): Promise<SharedRoutineState> {
  if (!isShareToken(token)) return { state: "missing" };
  const { data, error } = await client.rpc("shared_routine", { p_token_hash: hashShareToken(token) });
  if (error) {
    logFailure("sharedRoutine", "read", { code: error.code });
    return { state: "error" };
  }
  const routine = parseSharedRoutine(data);
  return routine && routine.exercises.length > 0 ? { state: "ok", routine } : { state: "missing" };
}
