import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import webpush from "web-push";
import type { RestAlertMessage } from "@/lib/rest-alerts/messages";
import type { PushMessage } from "./messages";

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}
export type PushOutcome = "sent" | "gone" | "failed";
type Sender = typeof webpush.sendNotification;

/** VAPID keys from the server environment, or null when reminders aren't configured. */
export function vapidKeys(env: Record<string, string | undefined>): { publicKey: string; privateKey: string } | null {
  const publicKey = env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  return publicKey && privateKey ? { publicKey, privateKey } : null;
}

/** Constant-time comparison of a presented secret with the configured one (at least 32 characters). */
export function secretMatches(given: string | null | undefined, expected: string | undefined): boolean {
  if (!given || !expected || expected.length < 32) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * Sends one push. "gone" means the phone unsubscribed or the subscription expired (404/410):
 * the caller should forget it. Messages live up to 30 minutes if the phone is offline, unless `ttl` (seconds) and
 * `urgency` say otherwise (the rest-over alert is useless a minute late, so it uses a short life and high urgency).
 */
export async function sendPush(
  target: PushTarget,
  message: PushMessage | RestAlertMessage,
  opts: { subject: string; keys: { publicKey: string; privateKey: string }; ttl?: number; urgency?: "normal" | "high" },
  send: Sender = webpush.sendNotification,
): Promise<PushOutcome> {
  try {
    await send({ endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } }, JSON.stringify(message), {
      vapidDetails: { subject: opts.subject, publicKey: opts.keys.publicKey, privateKey: opts.keys.privateKey },
      TTL: opts.ttl ?? 1800,
      urgency: opts.urgency ?? "normal",
      timeout: 10_000,
    });
    return "sent";
  } catch (e) {
    const status = (e as { statusCode?: number })?.statusCode;
    return status === 404 || status === 410 ? "gone" : "failed";
  }
}

/** Runs `fn` over `items` with at most `limit` in flight. */
export async function mapLimited<T, R>(items: readonly T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
