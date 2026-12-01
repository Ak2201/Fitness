import { describe, expect, it } from "vitest";
import { AUTO_SYNC_GAP_MS, DEFAULT_PREFS, isIOS, parsePrefs, shortcutRunUrl, shouldAutoSync, syncedAgo } from "./autoSync";

const NOW = Date.parse("2026-12-02T10:00:00Z");
const base = { prefs: { ...DEFAULT_PREFS, auto: true }, ios: true, standalone: true, online: true, pathname: "/dashboard", now: NOW };

describe("shouldAutoSync", () => {
  it("runs on an iPhone home-screen app when turned on and never run before", () => {
    expect(shouldAutoSync(base)).toBe(true);
  });
  it("needs the setting, iOS, the home-screen app and a connection", () => {
    expect(shouldAutoSync({ ...base, prefs: DEFAULT_PREFS })).toBe(false);
    expect(shouldAutoSync({ ...base, ios: false })).toBe(false);
    expect(shouldAutoSync({ ...base, standalone: false })).toBe(false);
    expect(shouldAutoSync({ ...base, online: false })).toBe(false);
  });
  it("waits 3 hours between automatic runs", () => {
    expect(shouldAutoSync({ ...base, prefs: { ...base.prefs, lastRunAt: NOW - AUTO_SYNC_GAP_MS + 1000 } })).toBe(false);
    expect(shouldAutoSync({ ...base, prefs: { ...base.prefs, lastRunAt: NOW - AUTO_SYNC_GAP_MS } })).toBe(true);
  });
  it("never interrupts a workout in progress or an edit", () => {
    expect(shouldAutoSync({ ...base, pathname: "/workout/log/7c0e" })).toBe(false);
    expect(shouldAutoSync({ ...base, pathname: "/workout/history/7c0e/edit" })).toBe(false);
    expect(shouldAutoSync({ ...base, pathname: "/workout" })).toBe(true);
  });
});

describe("parsePrefs", () => {
  it("falls back to defaults for missing or broken data", () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("{oops")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs(JSON.stringify({ auto: "yes", shortcutName: "  ", lastRunAt: "x" }))).toEqual(DEFAULT_PREFS);
  });
  it("keeps valid values", () => {
    expect(parsePrefs(JSON.stringify({ auto: true, shortcutName: " Health → app ", lastRunAt: 5 }))).toEqual({ auto: true, shortcutName: "Health → app", lastRunAt: 5 });
  });
});

describe("shortcutRunUrl", () => {
  it("encodes the name", () => {
    expect(shortcutRunUrl("FitPlan Sync")).toBe("shortcuts://run-shortcut?name=FitPlan%20Sync");
    expect(shortcutRunUrl("a&b")).toBe("shortcuts://run-shortcut?name=a%26b");
    expect(shortcutRunUrl("")).toBe("shortcuts://run-shortcut?name=FitPlan%20Sync");
  });
});

describe("isIOS", () => {
  it("detects iPhone and iPadOS (Mac user agent with touch)", () => {
    expect(isIOS("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5)).toBe(true);
    expect(isIOS("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe(true);
    expect(isIOS("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe(false);
  });
});

describe("syncedAgo", () => {
  it("words the time since the last sync", () => {
    expect(syncedAgo(null, NOW)).toBeNull();
    expect(syncedAgo("2026-12-02T09:59:30Z", NOW)).toBe("just now");
    expect(syncedAgo("2026-12-02T09:35:00Z", NOW)).toBe("25 min ago");
    expect(syncedAgo("2026-12-02T07:00:00Z", NOW)).toBe("3 h ago");
    expect(syncedAgo("2026-11-30T10:00:00Z", NOW)).toBe("2 days ago");
  });
});
