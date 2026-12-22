import { openTokens, sealTokens, type SessionTokens } from "@/lib/watch/shortcutKey";

/**
 * Strava tokens are sealed with STRAVA_TOKEN_SECRET (AES-256-GCM, the same "v1.<iv>.<data>.<tag>" format as the watch
 * keys) before they go into strava_connections.token_blob, so a copy of the database holds no usable token.
 */
export type StravaTokens = SessionTokens;

export const sealStravaTokens = (tokens: StravaTokens, key: Buffer) => sealTokens(tokens, key);
export const openStravaTokens = (blob: string, key: Buffer) => openTokens(blob, key);

/** Strava access tokens last six hours; refresh five minutes early (or when the expiry is unknown). */
export function needsRefresh(tokens: StravaTokens, nowMs: number, marginSeconds = 300): boolean {
  return tokens.expiresAt === null || tokens.expiresAt - nowMs / 1000 < marginSeconds;
}

export function tokensFrom(body: { access_token: string; refresh_token: string; expires_at: number }): StravaTokens {
  return { accessToken: body.access_token, refreshToken: body.refresh_token, expiresAt: body.expires_at };
}
