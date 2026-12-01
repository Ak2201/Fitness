/**
 * The running rest timer, kept in this browser so it survives leaving the workout screen (the mini
 * workout bar shows it on other pages, and the workout screen picks it up again). Holds no health data:
 * only an end time, a length and the "next set" hint. Storage can be unavailable; everything no-ops then.
 */
export interface StoredRest {
  endsAt: number;
  totalSeconds: number;
  next?: string;
}

const KEY = "fp-rest-timer";
export const REST_EVENT = "fp-rest-change";

export function parseRest(raw: string | null, workoutId: string): StoredRest | null;
export function parseRest(raw: string | null): (StoredRest & { workoutId: string }) | null;
export function parseRest(raw: string | null, workoutId?: string): (StoredRest & { workoutId?: string }) | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.workoutId !== "string" || (workoutId !== undefined && o.workoutId !== workoutId)) return null;
  if (typeof o.endsAt !== "number" || !Number.isFinite(o.endsAt)) return null;
  if (typeof o.totalSeconds !== "number" || !(o.totalSeconds > 0) || o.totalSeconds > 3600) return null;
  const out: StoredRest & { workoutId?: string } = { endsAt: o.endsAt, totalSeconds: o.totalSeconds };
  if (typeof o.next === "string") out.next = o.next.slice(0, 120);
  if (workoutId === undefined) out.workoutId = o.workoutId;
  return out;
}

function notify() {
  try {
    window.dispatchEvent(new Event(REST_EVENT));
  } catch {
    // no window (tests without DOM)
  }
}

export function saveRest(workoutId: string, rest: StoredRest | null): void {
  try {
    if (rest === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ workoutId, ...rest }));
  } catch {
    // storage blocked: the timer still works on this screen
  }
  notify();
}

export function loadRest(workoutId: string): StoredRest | null {
  try {
    return parseRest(localStorage.getItem(KEY), workoutId);
  } catch {
    return null;
  }
}

/** The stored rest for whichever workout set it. */
export function loadAnyRest(): (StoredRest & { workoutId: string }) | null {
  try {
    return parseRest(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function clearRest(): void {
  saveRest("", null);
}
