import type { SaveSetInput } from "@/lib/validation/workout";

/**
 * Sets logged without signal wait here (persisted on the phone) and are sent later in order.
 * saveSet upserts by (workout, exercise, set number), so sending a set twice is harmless and only
 * the latest edit of each set needs to be kept.
 */
export interface QueuedSet {
  key: string;
  input: SaveSetInput;
  queuedAt: number;
  /** Times the server refused it (dropped connections don't count). */
  attempts: number;
}

export type SendResult = { ok: true; id?: string } | { ok: false; error: string };
export const MAX_ATTEMPTS = 3;

export const setKey = (i: Pick<SaveSetInput, "workoutId" | "exerciseSlug" | "setNumber">) => `${i.workoutId}|${i.exerciseSlug}|${i.setNumber}`;

export function enqueue(queue: readonly QueuedSet[], input: SaveSetInput, now: number): QueuedSet[] {
  const key = setKey(input);
  const item: QueuedSet = { key, input, queuedAt: now, attempts: 0 };
  const i = queue.findIndex((q) => q.key === key);
  if (i === -1) return [...queue, item];
  return queue.map((q, j) => (j === i ? item : q));
}

export function removeKey(queue: readonly QueuedSet[], key: string): { queue: QueuedSet[]; removed: boolean } {
  const next = queue.filter((q) => q.key !== key);
  return { queue: next, removed: next.length !== queue.length };
}

export interface FlushResult {
  remaining: QueuedSet[];
  saved: { key: string; id?: string }[];
  failed: { key: string; setNumber: number; exerciseSlug: string; error: string }[];
  /** The connection dropped during the flush. */
  offline: boolean;
}

/** Sends queued sets oldest first. A thrown error means no connection: stop and keep the rest. */
export async function flushQueue(queue: readonly QueuedSet[], send: (input: SaveSetInput) => Promise<SendResult>): Promise<FlushResult> {
  const result: FlushResult = { remaining: [], saved: [], failed: [], offline: false };
  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    let r: SendResult;
    try {
      r = await send(item.input);
    } catch {
      result.offline = true;
      result.remaining.push(...queue.slice(i));
      return result;
    }
    if (r.ok) {
      result.saved.push({ key: item.key, id: r.id });
    } else if (item.attempts + 1 >= MAX_ATTEMPTS) {
      result.failed.push({ key: item.key, setNumber: item.input.setNumber, exerciseSlug: item.input.exerciseSlug, error: r.error });
    } else {
      result.remaining.push({ ...item, attempts: item.attempts + 1 });
    }
  }
  return result;
}

/**
 * Last upload attempt before logging out: tries every queued set once (failures don't count as an attempt),
 * and returns what is still on the phone. Sets the server rejected are kept too, so the user is warned
 * about them instead of losing them silently.
 */
export async function uploadBeforeLeaving(
  queue: readonly QueuedSet[],
  send: (input: SaveSetInput) => Promise<SendResult>,
): Promise<QueuedSet[]> {
  const left: QueuedSet[] = [];
  for (let i = 0; i < queue.length; i++) {
    let r: SendResult;
    try {
      r = await send(queue[i].input);
    } catch {
      left.push(...queue.slice(i));
      break;
    }
    if (!r.ok) left.push(queue[i]);
  }
  return left;
}
