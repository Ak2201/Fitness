import "server-only";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { logFailure } from "@/lib/log";
import { dateInZone, isValidTimeZone } from "@/lib/time/zone";
import { anonClient, readJson, userClient, verifyAccessToken, type WatchContext } from "./route.server";
import { hashShortcutKey, openTokens, sealTokens, secretFrom, shortcutKeyFromHeader } from "./shortcutKey";

/**
 * Apple Watch Shortcut requests. The Shortcut sends its key; the server opens the key's own Supabase session
 * (sealed with WATCH_KEY_SECRET), refreshes it when it's about to expire, and runs the handler as the user under
 * RLS, exactly like the watch app. Replies are `{ ok, message, … }` with a short message the watch can show.
 */
export const say = (status: number, message: string, extra: Record<string, unknown> = {}) => NextResponse.json({ ok: status < 300, message, ...extra }, { status });
const SIGNED_OUT = "This key doesn't work any more. Make a new one under More → Apple Watch → Watch Shortcuts.";

export async function handleWatchShortcut<S extends z.ZodType>(
  request: Request,
  schema: S | null,
  handler: (input: z.infer<S>, ctx: WatchContext) => Promise<NextResponse>,
  now = new Date(),
): Promise<NextResponse> {
  const key = shortcutKeyFromHeader(request.headers.get("authorization"));
  if (!key) return say(401, "Missing key. Add your watch key to the Shortcut (More → Apple Watch → Watch Shortcuts).");
  const secret = secretFrom(process.env.WATCH_KEY_SECRET);
  if (!secret) return say(503, "Watch Shortcuts aren't switched on for this server yet.");

  let input: unknown = undefined;
  if (schema) {
    const read = await readJson(request);
    if (!read.ok) return say(400, "The Shortcut didn't send JSON.");
    const parsed = schema.safeParse(read.body);
    if (!parsed.success) return say(400, parsed.error.issues[0]?.message ?? "Some values didn't look right.");
    input = parsed.data;
  }

  const anon = anonClient();
  const keyHash = hashShortcutKey(key);
  const { data, error } = await anon.rpc("watch_key_session", { p_key_hash: keyHash });
  if (error?.code === "28000") return say(401, SIGNED_OUT);
  if (error?.code === "53400") return say(429, "Too many requests from this Shortcut. Try again in an hour.");
  if (error || !data) {
    logFailure("watch-shortcut", "key", error);
    return say(500, "Couldn't reach FitPlan. Please try again.");
  }
  const found = data as { deviceId: string; blob: string; timezone: string | null };
  let tokens = openTokens(found.blob, secret);
  if (!tokens) return say(401, SIGNED_OUT);

  // Refresh a couple of minutes early; Supabase rotates the refresh token, so store the new pair.
  if (!tokens.expiresAt || tokens.expiresAt - now.getTime() / 1000 < 120) {
    const { data: fresh, error: refreshError } = await anon.auth.refreshSession({ refresh_token: tokens.refreshToken });
    if (refreshError || !fresh?.session) return say(401, SIGNED_OUT);
    tokens = { accessToken: fresh.session.access_token, refreshToken: fresh.session.refresh_token, expiresAt: fresh.session.expires_at ?? null };
    // A fresh client: after refreshSession the first one acts as the user, who can't call the key functions.
    const { error: storeError } = await anonClient().rpc("watch_key_store", { p_key_hash: keyHash, p_blob: sealTokens(tokens, secret) });
    if (storeError) {
      // Without the rotated tokens saved, the next request would reuse an old refresh token: stop here.
      logFailure("watch-shortcut", "store", storeError);
      return say(500, "Couldn't reach FitPlan. Please try again.");
    }
  }

  const who = await verifyAccessToken(tokens.accessToken);
  if (!who) return say(401, SIGNED_OUT);
  const supabase = userClient(tokens.accessToken);
  const zone = isValidTimeZone(found.timezone) ? found.timezone : undefined;
  try {
    return await handler(input as z.infer<S>, { supabase, userId: who.userId, deviceId: found.deviceId, today: dateInZone(now, zone) });
  } catch (e) {
    logFailure("watch-shortcut", "route", e);
    return say(500, "Something went wrong. Please try again.");
  }
}
