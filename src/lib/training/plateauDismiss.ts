/**
 * "Not now" for a plateau hint: hidden per exercise for two weeks. Kept in localStorage on this device as
 * { slug: expiry ms } only (no numbers, no health data). Pure helpers; the component does the storage I/O.
 */
export const PLATEAU_DISMISS_KEY = "fitplan.plateau-dismissed";
export const PLATEAU_DISMISS_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 200;

export type DismissStore = Record<string, number>;

/** Whatever is stored (missing, damaged, old) → a clean store without expired entries. */
export function parseDismissStore(raw: string | null, now: number): DismissStore {
  if (!raw) return {};
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: DismissStore = {};
    for (const [slug, until] of Object.entries(v as Record<string, unknown>)) {
      if (/^[a-z0-9-]{1,80}$/.test(slug) && typeof until === "number" && Number.isFinite(until) && until > now) out[slug] = until;
    }
    return out;
  } catch {
    return {};
  }
}

export function isDismissed(store: DismissStore, slug: string, now: number): boolean {
  return (store[slug] ?? 0) > now;
}

/** Hides the slug's hint for two weeks from now (keeps the newest entries if the store grows large). */
export function dismiss(store: DismissStore, slug: string, now: number): DismissStore {
  const next = { ...store, [slug]: now + PLATEAU_DISMISS_MS };
  const entries = Object.entries(next).sort((a, b) => b[1] - a[1]).slice(0, MAX_ENTRIES);
  return Object.fromEntries(entries);
}
