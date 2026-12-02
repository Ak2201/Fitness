import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Apple Watch Shortcut keys. The Shortcut holds a key ("fw_" + 32 random bytes); the database keeps only its
 * SHA-256 hash and the key's Supabase session tokens sealed with the server's WATCH_KEY_SECRET (AES-256-GCM).
 * A database copy alone, or a key alone, can't act as you.
 */
export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  /** Unix seconds. */
  expiresAt: number | null;
}

const KEY = /^fw_[A-Za-z0-9_-]{43}$/;

export function generateShortcutKey(): { key: string; hash: string } {
  const key = `fw_${randomBytes(32).toString("base64url")}`;
  return { key, hash: hashShortcutKey(key) };
}

export const hashShortcutKey = (key: string) => createHash("sha256").update(key).digest("hex");

/** The key from an "Authorization: Bearer fw_…" header, or null. */
export function shortcutKeyFromHeader(header: string | null | undefined): string | null {
  const m = header?.match(/^Bearer\s+(\S+)$/i);
  return m && KEY.test(m[1]) ? m[1] : null;
}

/** The 32-byte secret from WATCH_KEY_SECRET (base64 or base64url), or null when it isn't set up. */
export function secretFrom(value: string | undefined): Buffer | null {
  if (!value) return null;
  const b = Buffer.from(value.trim(), "base64");
  return b.length === 32 ? b : null;
}

/** "v1.<iv>.<ciphertext>.<tag>" */
export function sealTokens(tokens: SessionTokens, secret: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secret, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(tokens), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), data.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
}

export function openTokens(blob: string, secret: Buffer): SessionTokens | null {
  const parts = blob.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return null;
  try {
    const [iv, data, tag] = parts.slice(1).map((p) => Buffer.from(p, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", secret, iv);
    decipher.setAuthTag(tag);
    const t = JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8")) as SessionTokens;
    return typeof t.accessToken === "string" && typeof t.refreshToken === "string" ? t : null;
  } catch {
    return null;
  }
}
