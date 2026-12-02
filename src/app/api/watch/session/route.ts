import { NextResponse } from "next/server";
import { anonClient, readJson, signedOut, userClient, verifyAccessToken, watchError } from "@/lib/watch/route.server";
import { watchRefreshSchema } from "@/lib/validation/watch";

/** Refreshes the watch's session (Supabase rotates the refresh token). Fails once the watch is signed out. */
export async function POST(request: Request) {
  const read = await readJson(request);
  if (!read.ok) return read.response;
  const parsed = watchRefreshSchema.safeParse(read.body);
  if (!parsed.success) return watchError(400, "Expected a refresh token.");

  const { data, error } = await anonClient().auth.refreshSession({ refresh_token: parsed.data.refreshToken });
  const session = data?.session;
  if (error || !session) return signedOut();
  const who = await verifyAccessToken(session.access_token);
  if (!who) return signedOut();
  const { data: device } = await userClient(session.access_token).from("watch_devices").select("id").eq("session_id", who.sessionId).maybeSingle();
  if (!device) return signedOut();
  return NextResponse.json({ accessToken: session.access_token, refreshToken: session.refresh_token, expiresAt: session.expires_at ?? null });
}
