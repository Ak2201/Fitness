import { createHash, randomBytes } from "node:crypto";

/**
 * Personal access tokens for iPhone Shortcuts: "fp_" + 32 random bytes (base64url). Only the
 * SHA-256 hash is stored; the prefix (6 characters) lets you tell tokens apart in the list.
 */
const TOKEN = /^fp_[A-Za-z0-9_-]{43}$/;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function generateToken(): { token: string; hash: string; prefix: string } {
  const token = `fp_${randomBytes(32).toString("base64url")}`;
  return { token, hash: hashToken(token), prefix: token.slice(3, 9) };
}

export function tokenFromHeader(header: string | null | undefined): string | null {
  const m = header?.match(/^Bearer\s+(\S+)$/i);
  return m && TOKEN.test(m[1]) ? m[1] : null;
}

/** Today's date (YYYY-MM-DD) in the user's time zone, or UTC when unknown. */
export function localToday(timezone: string | null | undefined, now = new Date()): string {
  try {
    return now.toLocaleDateString("en-CA", { timeZone: timezone ?? "UTC" });
  } catch {
    return now.toISOString().slice(0, 10);
  }
}
