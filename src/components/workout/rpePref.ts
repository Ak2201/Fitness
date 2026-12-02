"use client";

import { useSyncExternalStore } from "react";

/** Whether set tables show an RPE column. Kept per device; off by default (rows with an RPE still show it). */
const KEY = "fitplan.showRpe";
const EVENT = "fitplan-rpe";

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setShowRpe(on: boolean): void {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: the choice lasts for this visit only.
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useShowRpe(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
