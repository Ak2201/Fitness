/**
 * Small sliding-window rate limiter kept in memory. Good enough for one user on one server
 * instance; resets on restart. (A shared store is planned with the AI routes in Phase 6.)
 */
export function createRateLimiter({ limit, windowMs }: { limit: number; windowMs: number }) {
  const hits = new Map<string, number[]>();

  return function check(key: string, now: number = Date.now()): { ok: boolean; retryAfterSeconds: number } {
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      hits.set(key, recent);
      return { ok: false, retryAfterSeconds: Math.ceil((windowMs - (now - recent[0])) / 1000) };
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 10_000) hits.clear(); // bound memory
    return { ok: true, retryAfterSeconds: 0 };
  };
}
