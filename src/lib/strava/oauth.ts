import { z } from "zod";

/** Strava OAuth (authorization code). We ask to create activities and to read them (for the import). */
export const STRAVA_SCOPE = "activity:write,activity:read";
export const STRAVA_AUTHORIZE_URL = "https://www.strava.com/oauth/authorize";
export const STRAVA_CALLBACK_PATH = "/api/strava/callback";

export function authorizeUrl({ clientId, redirectUri, state }: { clientId: string; redirectUri: string; state: string }): string {
  const q = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: "code", approval_prompt: "force", scope: STRAVA_SCOPE, state });
  return `${STRAVA_AUTHORIZE_URL}?${q}`;
}

/** What Strava sends back to the callback: `code`, the granted `scope` and our `state`, or `error=access_denied`. */
export const callbackSchema = z.object({
  code: z.string().regex(/^[A-Za-z0-9]{10,200}$/).optional(),
  scope: z.string().max(200).optional(),
  state: z.string().min(10).max(400),
  error: z.string().max(100).optional(),
});

/** Strava sends the scopes the user actually allowed, comma separated; the user can untick boxes. */
export function grantedScopes(scope: string | null | undefined): string[] {
  return (scope ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[a-z_:]{1,40}$/.test(s));
}

export const canUpload = (scopes: readonly string[]) => scopes.includes("activity:write");
export const canRead = (scopes: readonly string[]) => scopes.includes("activity:read") || scopes.includes("activity:read_all");

/** Where the Connections page is, with a `strava` flag for the message it shows. */
export type ConnectOutcome = "connected" | "denied" | "scope" | "expired" | "error" | "off";
export const connectionsUrl = (origin: string, outcome: ConnectOutcome) => `${origin}/more/connections?strava=${outcome}`;
