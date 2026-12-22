import { restAlertSeconds } from "./schedule";

/**
 * Keeps the server's single pending rest alert in step with the rest timer on this phone. Last wish wins: changes are
 * gathered for a short pause (quick ±15 taps send one request), only one request is in flight at a time, and when it
 * returns the latest wish is sent if it differs. `send(seconds)` schedules, `send(null)` cancels; it resolves to
 * false on failure (the next change is then always sent). Never throws, never blocks the caller.
 */
export interface RestAlertSync {
  /** The rest end time (epoch ms) to alert at, or null for no alert. */
  set(endsAt: number | null): void;
}

type Sent = number | null | "unknown";

export function createRestAlertSync({
  send,
  now = Date.now,
  debounceMs = 400,
}: {
  send: (seconds: number | null) => Promise<boolean>;
  now?: () => number;
  debounceMs?: number;
}): RestAlertSync {
  let want: number | null = null;
  let sent: Sent = null;
  let busy = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = async () => {
    timer = null;
    if (busy) return;
    const target = want;
    const seconds = target === null ? null : restAlertSeconds(target, now());
    const key = seconds === null ? null : target;
    if (key === sent) return;
    busy = true;
    let ok = false;
    try {
      ok = await send(seconds);
    } catch {
      ok = false;
    }
    busy = false;
    sent = ok ? key : "unknown";
    if (want !== target) void flush();
  };

  return {
    set(endsAt) {
      want = endsAt;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void flush(), debounceMs);
    },
  };
}
