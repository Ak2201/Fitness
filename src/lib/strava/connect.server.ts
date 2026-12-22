import "server-only";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logFailure } from "@/lib/log";
import type { Database } from "@/types/database";
import { createStravaApi, type StravaApi } from "./api";
import type { StravaConfig } from "./config";
import { authorizeUrl, callbackSchema, canUpload, connectionsUrl, grantedScopes, STRAVA_CALLBACK_PATH } from "./oauth";
import { saveStravaConnection } from "./service.server";
import { createState, STATE_COOKIE, STATE_TTL_SECONDS, verifyState } from "./state";

/**
 * "Connect Strava": GET /api/strava/connect sends the browser to Strava with a signed state that is also kept in an
 * httpOnly cookie; GET /api/strava/callback checks it, swaps the code for tokens on the server and stores them sealed.
 * Both always end on More → Connections with a short outcome flag. Tokens never reach the browser.
 */
type User = { supabase: SupabaseClient<Database>; userId: string } | null;
const COOKIE_PATH = "/api/strava";

const cookieOptions = (origin: string, maxAge: number) => ({
  httpOnly: true,
  // Lax, not Strict: the cookie has to come back on the top-level redirect from strava.com.
  sameSite: "lax" as const,
  secure: origin.startsWith("https:"),
  path: COOKIE_PATH,
  maxAge,
});
const noStore = (res: NextResponse) => {
  res.headers.set("Cache-Control", "no-store");
  return res;
};

export function startConnect(origin: string, user: User, config: StravaConfig | null, now = new Date()): NextResponse {
  if (!user) return noStore(NextResponse.redirect(`${origin}/login?next=${encodeURIComponent("/more/connections")}`));
  if (!config) return noStore(NextResponse.redirect(connectionsUrl(origin, "off")));
  const state = createState(user.userId, config.tokenKey, now);
  const res = NextResponse.redirect(authorizeUrl({ clientId: config.clientId, redirectUri: `${origin}${STRAVA_CALLBACK_PATH}`, state }));
  res.cookies.set(STATE_COOKIE, state, cookieOptions(origin, STATE_TTL_SECONDS));
  return noStore(res);
}

export async function finishConnect(
  url: URL,
  cookie: string | undefined,
  user: User,
  config: StravaConfig | null,
  deps: { api?: StravaApi; now?: Date } = {},
): Promise<NextResponse> {
  const origin = url.origin;
  const done = (outcome: Parameters<typeof connectionsUrl>[1]) => {
    const res = NextResponse.redirect(connectionsUrl(origin, outcome));
    res.cookies.set(STATE_COOKIE, "", cookieOptions(origin, 0));
    return noStore(res);
  };
  if (!user) return noStore(NextResponse.redirect(`${origin}/login?next=${encodeURIComponent("/more/connections")}`));
  if (!config) return done("off");

  const parsed = callbackSchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success || !verifyState(parsed.data.state, cookie, user.userId, config.tokenKey, deps.now)) return done("expired");
  const q = parsed.data;
  if (q.error || !q.code) return done("denied");
  const scopes = grantedScopes(q.scope);
  if (!canUpload(scopes)) return done("scope");

  const api = deps.api ?? createStravaApi(config);
  const exchanged = await api.exchangeCode(q.code);
  if (!exchanged.ok) {
    logFailure("strava", "exchange", { status: exchanged.status });
    return done("error");
  }
  const saved = await saveStravaConnection(user.supabase, user.userId, config, { ...exchanged.data, scope: scopes.join(",") });
  return done(saved ? "connected" : "error");
}
