/**
 * Automatic Apple Health sync. A web app can't read Health, so the app asks the "FitPlan Sync" iPhone
 * Shortcut to run (it reads Health and posts to /api/shortcuts/health). These are the rules for when.
 */

export const DEFAULT_SHORTCUT_NAME = "FitPlan Sync";
/** Don't bounce to Shortcuts more often than this when the app is opened again and again. */
export const AUTO_SYNC_GAP_MS = 3 * 60 * 60 * 1000;
/** Coming back within this long after starting a sync → refresh the page to show the new numbers. */
export const RETURN_WINDOW_MS = 5 * 60 * 1000;

export interface HealthSyncPrefs {
  /** Run the Shortcut when the app is opened (this phone only). */
  auto: boolean;
  shortcutName: string;
  /** When this phone last started the Shortcut (ms since epoch). */
  lastRunAt: number | null;
}

export const DEFAULT_PREFS: HealthSyncPrefs = { auto: false, shortcutName: DEFAULT_SHORTCUT_NAME, lastRunAt: null };

export function parsePrefs(raw: string | null): HealthSyncPrefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const v = JSON.parse(raw) as Partial<HealthSyncPrefs>;
    const name = typeof v.shortcutName === "string" ? cleanShortcutName(v.shortcutName) : "";
    return {
      auto: v.auto === true,
      shortcutName: name || DEFAULT_SHORTCUT_NAME,
      lastRunAt: typeof v.lastRunAt === "number" && Number.isFinite(v.lastRunAt) ? v.lastRunAt : null,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export const cleanShortcutName = (s: string) => s.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 60);

export function isIOS(userAgent: string, touchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1);
}

/** Opens the Shortcuts app and runs the named shortcut; iOS shows a "◀ FitPlan" link to come back. */
export function shortcutRunUrl(name: string): string {
  return `shortcuts://run-shortcut?name=${encodeURIComponent(cleanShortcutName(name) || DEFAULT_SHORTCUT_NAME)}`;
}

/** Pages where jumping away would interrupt you (a workout in progress, editing one). */
const BUSY = [/^\/workout\/log\//, /^\/workout\/history\/[^/]+\/edit/, /^\/onboarding/];

export interface AutoSyncContext {
  prefs: HealthSyncPrefs;
  ios: boolean;
  /** Opened from the home screen, not a Safari tab. */
  standalone: boolean;
  online: boolean;
  pathname: string;
  now: number;
}

export function shouldAutoSync({ prefs, ios, standalone, online, pathname, now }: AutoSyncContext): boolean {
  if (!prefs.auto || !ios || !standalone || !online) return false;
  if (BUSY.some((r) => r.test(pathname))) return false;
  return prefs.lastRunAt === null || now - prefs.lastRunAt >= AUTO_SYNC_GAP_MS;
}

/** "just now", "25 min ago", "3 h ago", "2 days ago". */
export function syncedAgo(iso: string | null, now: number): string | null {
  if (!iso) return null;
  const ms = now - Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 2) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 36) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}
