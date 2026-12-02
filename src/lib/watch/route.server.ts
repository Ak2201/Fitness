import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { logFailure } from "@/lib/log";
import { supabaseEnv } from "@/lib/supabase/env";
import { dateInZone, isValidTimeZone } from "@/lib/time/zone";
import type { Database } from "@/types/database";

/**
 * Apple Watch routes. The watch holds its own Supabase session (handed over with a pairing code), so a
 * request carries a normal access token: queries run as the user under RLS, exactly like the web app.
 * A session is only accepted while its watch is still listed under More → Apple Watch, so signing a
 * watch out works at once (even before its access token expires).
 */
type Client = SupabaseClient<Database>;
export interface WatchContext {
  supabase: Client;
  userId: string;
  deviceId: string;
  /** The user's local date, from the watch's time zone (X-Time-Zone header). */
  today: string;
}

const MAX_BODY = 10_000;
const BEARER = /^Bearer\s+([A-Za-z0-9._-]{20,4096})$/;

/** `{ error }` with a short message the watch can show; `signedOut` tells it to ask for a new code. */
export const watchError = (status: number, error: string, extra: Record<string, unknown> = {}) => NextResponse.json({ error, ...extra }, { status });
export const signedOut = () => watchError(401, "This watch was signed out. Pair it again from More → Apple Watch.", { signedOut: true });

/** A Supabase client with no session of its own (for pairing and refreshing). */
export function anonClient(): Client {
  const { url, key } = supabaseEnv();
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

/** A Supabase client acting as the owner of `accessToken` (RLS applies). */
export function userClient(accessToken: string): Client {
  const { url, key } = supabaseEnv();
  return createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** The verified user and auth session of an access token, or null. */
export async function verifyAccessToken(accessToken: string): Promise<{ userId: string; sessionId: string } | null> {
  const { data, error } = await anonClient().auth.getClaims(accessToken);
  const claims = data?.claims as { sub?: string; session_id?: string; role?: string } | undefined;
  if (error || !claims?.sub || !claims.session_id || claims.role !== "authenticated") return null;
  return { userId: claims.sub, sessionId: claims.session_id };
}

export function todayFor(request: Request, now = new Date()): string {
  const tz = request.headers.get("x-time-zone") ?? undefined;
  return dateInZone(now, isValidTimeZone(tz) ? tz : undefined);
}

export async function readJson(request: Request): Promise<{ ok: true; body: unknown } | { ok: false; response: NextResponse }> {
  const text = await request.text();
  if (text.length > MAX_BODY) return { ok: false, response: watchError(413, "That request is too large.") };
  try {
    return { ok: true, body: text.trim() ? JSON.parse(text) : {} };
  } catch {
    return { ok: false, response: watchError(400, "Expected JSON.") };
  }
}

/**
 * Authenticates a watch request, validates its JSON body with `schema` (when given) and runs `handler`.
 * Unexpected failures are logged without any request data.
 */
export async function handleWatch<S extends z.ZodType>(
  request: Request,
  schema: S | null,
  handler: (input: z.infer<S>, ctx: WatchContext) => Promise<NextResponse>,
): Promise<NextResponse> {
  const token = request.headers.get("authorization")?.match(BEARER)?.[1];
  if (!token) return signedOut();
  const who = await verifyAccessToken(token);
  if (!who) return watchError(401, "Session expired.", { expired: true });

  const supabase = userClient(token);
  const { data: device } = await supabase.from("watch_devices").select("id, last_seen_at").eq("session_id", who.sessionId).maybeSingle();
  if (!device) return signedOut();
  if (!device.last_seen_at || Date.now() - Date.parse(device.last_seen_at) > 5 * 60_000) {
    await supabase.from("watch_devices").update({ last_seen_at: new Date().toISOString() }).eq("id", device.id);
  }

  let input: unknown = undefined;
  if (schema) {
    const read = await readJson(request);
    if (!read.ok) return read.response;
    const parsed = schema.safeParse(read.body);
    if (!parsed.success) return watchError(400, parsed.error.issues[0]?.message ?? "Some values didn't look right.");
    input = parsed.data;
  }
  try {
    return await handler(input as z.infer<S>, { supabase, userId: who.userId, deviceId: device.id, today: todayFor(request) });
  } catch (e) {
    logFailure("watch", "route", { code: (e as { code?: string })?.code });
    return watchError(500, "Something went wrong. Please try again.");
  }
}
