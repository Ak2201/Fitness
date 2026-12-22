import type { NextRequest } from "next/server";
import { getApiUser } from "@/lib/auth/session";
import { stravaConfig } from "@/lib/strava/config";
import { startConnect } from "@/lib/strava/connect.server";

/** "Connect Strava" (a plain link from More → Connections): off to Strava's consent page with a signed state. */
export async function GET(request: NextRequest) {
  return startConnect(request.nextUrl.origin, await getApiUser(), stravaConfig());
}
