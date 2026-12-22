import type { NextRequest } from "next/server";
import { getApiUser } from "@/lib/auth/session";
import { stravaConfig } from "@/lib/strava/config";
import { finishConnect } from "@/lib/strava/connect.server";
import { STATE_COOKIE } from "@/lib/strava/state";

/** Strava sends the browser back here with a code; the server swaps it for tokens and stores them sealed. */
export async function GET(request: NextRequest) {
  return finishConnect(new URL(request.nextUrl.href), request.cookies.get(STATE_COOKIE)?.value, await getApiUser(), stravaConfig());
}
