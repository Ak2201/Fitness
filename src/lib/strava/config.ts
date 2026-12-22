import { secretFrom } from "@/lib/watch/shortcutKey";

/**
 * Strava connection settings. The feature is off (nothing shows, routes answer "not set up") unless all three are set:
 * STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET from the Strava API application, and STRAVA_TOKEN_SECRET (32 random
 * bytes, base64) that seals the stored tokens. Server only.
 */
export interface StravaConfig {
  clientId: string;
  clientSecret: string;
  tokenKey: Buffer;
}

type Env = Record<string, string | undefined>;

export function stravaConfig(env: Env = process.env): StravaConfig | null {
  const clientId = env.STRAVA_CLIENT_ID?.trim();
  const clientSecret = env.STRAVA_CLIENT_SECRET?.trim();
  const tokenKey = secretFrom(env.STRAVA_TOKEN_SECRET);
  if (!clientId || !/^\d{1,12}$/.test(clientId) || !clientSecret || !tokenKey) return null;
  return { clientId, clientSecret, tokenKey };
}
