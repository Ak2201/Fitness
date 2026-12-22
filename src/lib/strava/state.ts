import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * The OAuth `state` for "Connect Strava": `<payload>.<signature>`, where the payload names the user and an expiry and the
 * signature is an HMAC with a key derived from STRAVA_TOKEN_SECRET. The same value is kept in an httpOnly cookie, so the
 * callback only accepts a state that this browser started, for the signed-in user, within 10 minutes.
 */
export const STATE_COOKIE = "fp_strava_state";
export const STATE_TTL_SECONDS = 600;

const stateKey = (key: Buffer) => createHmac("sha256", key).update("fitplan-strava-oauth-state").digest();
const sign = (payload: string, key: Buffer) => createHmac("sha256", stateKey(key)).update(payload).digest("base64url");

function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function createState(userId: string, key: Buffer, now = new Date()): string {
  const payload = Buffer.from(JSON.stringify({ u: userId, e: Math.floor(now.getTime() / 1000) + STATE_TTL_SECONDS, n: randomBytes(12).toString("base64url") })).toString(
    "base64url",
  );
  return `${payload}.${sign(payload, key)}`;
}

export function verifyState(state: string | null | undefined, cookie: string | null | undefined, userId: string, key: Buffer, now = new Date()): boolean {
  if (!state || !cookie || state.length > 400 || !sameText(state, cookie)) return false;
  const parts = state.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!sameText(sig, sign(payload, key))) return false;
  try {
    const p = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { u?: unknown; e?: unknown };
    return typeof p.u === "string" && sameText(p.u, userId) && typeof p.e === "number" && p.e > now.getTime() / 1000;
  } catch {
    return false;
  }
}
