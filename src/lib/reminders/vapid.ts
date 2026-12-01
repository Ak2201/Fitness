/** The VAPID public key (base64url) as the bytes PushManager.subscribe() wants. */
export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (value.length % 4)) % 4);
  const b64 = (value + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** "13:00:00" from Postgres → "13:00" for <input type="time">; null → "". */
export const toTimeInput = (t: string | null | undefined) => (t ? t.slice(0, 5) : "");
