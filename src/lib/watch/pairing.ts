import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt, scrypt } from "node:crypto";

/**
 * Apple Watch pairing codes. The code is shown on the phone and typed on the watch; the server keeps only
 * its SHA-256 hash (to find the row) and the watch session's refresh token encrypted with a key derived
 * from the code (scrypt + AES-256-GCM), so the stored row is useless without the code itself.
 */

/** No 0/O, 1/I/L: easy to read on a phone and type on a watch. 31^8 ≈ 8.5 × 10^11 codes. */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const PAIRING_MINUTES = 10;

export function generatePairingCode(): string {
  let s = "";
  for (let i = 0; i < 8; i++) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

/** "k7p2 9qxm" → "K7P2-9QXM"; null when it can't be a code. */
export function normalizePairingCode(raw: string): string | null {
  const s = raw.toUpperCase().replace(/[\s-]+/g, "");
  if (s.length !== 8 || [...s].some((ch) => !CODE_ALPHABET.includes(ch))) return null;
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

/** Hash of the normalised code (the raw input if it can't be normalised, which then matches nothing). */
export function hashPairingCode(raw: string): string {
  return createHash("sha256")
    .update(`fitplan-watch|${normalizePairingCode(raw) ?? raw}`)
    .digest("hex");
}

const b64 = (b: Buffer) => b.toString("base64url");
const keyFor = (code: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => scrypt(code, salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? reject(e) : resolve(k))));

/** "v1.<salt>.<iv>.<ciphertext>.<tag>" (base64url parts). */
export async function encryptPayload(secret: string, code: string): Promise<string> {
  const normalized = normalizePairingCode(code);
  if (!normalized) throw new Error("invalid pairing code");
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", await keyFor(normalized, salt), iv);
  const data = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return ["v1", b64(salt), b64(iv), b64(data), b64(cipher.getAuthTag())].join(".");
}

/** The secret, or null for a wrong code or a damaged payload. */
export async function decryptPayload(payload: string, code: string): Promise<string | null> {
  const normalized = normalizePairingCode(code);
  const parts = payload.split(".");
  if (!normalized || parts.length !== 5 || parts[0] !== "v1") return null;
  try {
    const [salt, iv, data, tag] = parts.slice(1).map((p) => Buffer.from(p, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", await keyFor(normalized, salt), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
