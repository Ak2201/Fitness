"use server";

import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { createPairingSchema, createShortcutKeySchema, watchDeviceIdSchema } from "@/lib/validation/watch";
import { encryptPayload, generatePairingCode, hashPairingCode, PAIRING_MINUTES } from "@/lib/watch/pairing";
import { verifyAccessToken } from "@/lib/watch/route.server";
import { generateShortcutKey, sealTokens, secretFrom } from "@/lib/watch/shortcutKey";
import { isValidTimeZone } from "@/lib/time/zone";

const MAX_WATCHES = 5;
export type PairingResult = { ok: true; code: string; deviceId: string; expiresAt: string } | { ok: false; error: string };
export type ActionResult = { ok: true } | { ok: false; error: string };
export type ShortcutKeyResult = { ok: true; key: string } | { ok: false; error: string };

type Supa = Awaited<ReturnType<typeof requireUser>>["supabase"];

/** Ends an auth session we were handed but won't use (via a throwaway device row, so the session is deleted). */
async function endSession(supabase: Supa, userId: string, sessionId: string) {
  const { data } = await supabase.from("watch_devices").insert({ user_id: userId, name: "Unused", session_id: sessionId }).select("id").single();
  if (data) await supabase.rpc("watch_sign_out", { p_device_id: data.id });
}

/** Watches that never typed their code: sign them out (their sessions end too). */
async function clearStale(supabase: Supa) {
  const cutoff = new Date(Date.now() - (PAIRING_MINUTES + 5) * 60_000).toISOString();
  const { data } = await supabase.from("watch_devices").select("id").is("paired_at", null).lt("created_at", cutoff);
  for (const d of data ?? []) await supabase.rpc("watch_sign_out", { p_device_id: d.id });
}

/**
 * Hands the separate session the phone just opened (after you confirmed your password) to a watch: stores
 * its refresh token for 10 minutes, encrypted with a new pairing code, and returns the code to show.
 */
export async function createWatchPairing(input: unknown): Promise<PairingResult> {
  const parsed = createPairingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something went wrong. Please try again." };
  const { supabase, userId } = await requireUser();
  const { data: mine } = await supabase.auth.getClaims();
  const who = await verifyAccessToken(parsed.data.accessToken);
  // It must be a new session of the signed-in user, never this browser's own.
  if (!who || who.userId !== userId || who.sessionId === (mine?.claims as { session_id?: string } | undefined)?.session_id) {
    return { ok: false, error: "Couldn't confirm it's you. Please try again." };
  }

  await clearStale(supabase);
  const { count } = await supabase.from("watch_devices").select("id", { count: "exact", head: true });
  if ((count ?? 0) >= MAX_WATCHES) {
    await endSession(supabase, userId, who.sessionId);
    return { ok: false, error: `You can pair up to ${MAX_WATCHES} watches. Sign one out first.` };
  }

  const { data: device, error } = await supabase
    .from("watch_devices")
    .insert({ user_id: userId, name: parsed.data.name, session_id: who.sessionId })
    .select("id")
    .single();
  if (error || !device) {
    logFailure("watch", "device insert", error);
    return { ok: false, error: "Couldn't start pairing. Please try again." };
  }
  const code = generatePairingCode();
  const expiresAt = new Date(Date.now() + PAIRING_MINUTES * 60_000).toISOString();
  const { error: pairError } = await supabase.from("watch_pairings").insert({
    user_id: userId,
    device_id: device.id,
    code_hash: hashPairingCode(code),
    payload: await encryptPayload(parsed.data.refreshToken, code),
    expires_at: expiresAt,
  });
  if (pairError) {
    logFailure("watch", "pairing insert", pairError);
    await supabase.rpc("watch_sign_out", { p_device_id: device.id });
    return { ok: false, error: "Couldn't start pairing. Please try again." };
  }
  return { ok: true, code, deviceId: device.id, expiresAt };
}

/** Signs a watch out (or cancels a pairing that hasn't been typed in yet). Its session ends at once. */
export async function signOutWatch(input: unknown): Promise<ActionResult> {
  const parsed = watchDeviceIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Unknown watch." };
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("watch_sign_out", { p_device_id: parsed.data.id });
  if (error) {
    logFailure("watch", "sign out", error);
    return { ok: false, error: "Couldn't sign it out. Please try again." };
  }
  return { ok: true };
}

/**
 * A key for the Apple Watch Shortcuts. The phone just opened a separate session (after you confirmed your
 * password); the server keeps its tokens sealed with WATCH_KEY_SECRET and returns a key (shown once, only its
 * hash is stored) that the Shortcuts send. Signing it out ends that session.
 */
export async function createShortcutKey(input: unknown): Promise<ShortcutKeyResult> {
  const parsed = createShortcutKeySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something went wrong. Please try again." };
  const { supabase, userId } = await requireUser();
  const { data: mine } = await supabase.auth.getClaims();
  const who = await verifyAccessToken(parsed.data.accessToken);
  if (!who || who.userId !== userId || who.sessionId === (mine?.claims as { session_id?: string } | undefined)?.session_id) {
    return { ok: false, error: "Couldn't confirm it's you. Please try again." };
  }
  const secret = secretFrom(process.env.WATCH_KEY_SECRET);
  if (!secret) {
    await endSession(supabase, userId, who.sessionId);
    return { ok: false, error: "Watch Shortcuts aren't switched on for this server yet." };
  }
  await clearStale(supabase);
  const { count } = await supabase.from("watch_devices").select("id", { count: "exact", head: true });
  if ((count ?? 0) >= MAX_WATCHES) {
    await endSession(supabase, userId, who.sessionId);
    return { ok: false, error: `You can have up to ${MAX_WATCHES} watches and Shortcut keys. Sign one out first.` };
  }
  const k = generateShortcutKey();
  const tz = parsed.data.timezone && isValidTimeZone(parsed.data.timezone) ? parsed.data.timezone : null;
  const { error } = await supabase.from("watch_devices").insert({
    user_id: userId,
    name: "Watch Shortcuts",
    session_id: who.sessionId,
    kind: "shortcut",
    key_hash: k.hash,
    token_blob: sealTokens({ accessToken: parsed.data.accessToken, refreshToken: parsed.data.refreshToken, expiresAt: null }, secret),
    timezone: tz,
    paired_at: new Date().toISOString(),
  });
  if (error) {
    logFailure("watch", "shortcut key insert", error);
    return { ok: false, error: "Couldn't make a key. Please try again." };
  }
  return { ok: true, key: k.key };
}
