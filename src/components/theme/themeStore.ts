"use client";

import { parseTheme, resolveTheme, THEME_KEY, type ThemeChoice } from "@/lib/theme";

const EVENT = "fitplan-theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

export function readTheme(): ThemeChoice {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return "system";
  }
}

const systemDark = () => typeof window !== "undefined" && window.matchMedia?.(DARK_QUERY).matches === true;

/** Puts the right class on <html> (the inline head script does the same before the first paint). */
export function applyTheme(choice: ThemeChoice = readTheme()): void {
  const dark = resolveTheme(choice, systemDark()) === "dark";
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
}

export function writeTheme(choice: ThemeChoice): void {
  try {
    if (choice === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Storage blocked (private mode): still switch for this visit.
  }
  applyTheme(choice);
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeTheme(onChange: () => void): () => void {
  const media = window.matchMedia?.(DARK_QUERY);
  const onSystem = () => {
    if (readTheme() === "system") applyTheme("system");
    onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onSystem);
  media?.addEventListener?.("change", onSystem);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onSystem);
    media?.removeEventListener?.("change", onSystem);
  };
}
