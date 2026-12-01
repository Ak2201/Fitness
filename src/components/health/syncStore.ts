"use client";

import { DEFAULT_PREFS, parsePrefs, shortcutRunUrl, type HealthSyncPrefs } from "@/lib/health/autoSync";

/** This phone's Health-sync settings. Stored on the device only; losing them just turns auto-sync off. */
const KEY = "fitplan.healthSync";

export function readPrefs(): HealthSyncPrefs {
  try {
    return parsePrefs(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_PREFS;
  }
}

const CHANGE = "fitplan:health-sync-prefs";

export function writePrefs(prefs: HealthSyncPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Private mode or storage blocked: the setting just won't stick.
  }
  window.dispatchEvent(new Event(CHANGE));
}

/** For useSyncExternalStore: the raw stored string is a stable snapshot (parse it with parsePrefs). */
export function subscribePrefs(onChange: () => void): () => void {
  window.addEventListener(CHANGE, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function prefsSnapshot(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function clearPrefs(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing stored.
  }
}

/** Hands over to the Shortcuts app, which reads Apple Health and posts it back to the app. */
export function runSyncShortcut(now = Date.now()): void {
  const prefs = readPrefs();
  writePrefs({ ...prefs, lastRunAt: now });
  window.location.href = shortcutRunUrl(prefs.shortcutName);
}
