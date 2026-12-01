"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { isIOS, RETURN_WINDOW_MS, shouldAutoSync } from "@/lib/health/autoSync";
import { readPrefs, runSyncShortcut } from "./syncStore";

const standalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches === true || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/**
 * When the home-screen app opens (or comes back to the front) on an iPhone with "Sync when I open the app"
 * turned on, runs the FitPlan Sync Shortcut (at most every 3 hours), then refreshes the page on return so
 * the new steps, energy and Watch workouts show up.
 */
export function HealthAutoSync() {
  const pathname = usePathname();
  const router = useRouter();
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    let away = false;
    const check = () => {
      if (document.visibilityState !== "visible") {
        away = true;
        return;
      }
      const prefs = readPrefs();
      const now = Date.now();
      if (away && prefs.lastRunAt !== null && now - prefs.lastRunAt < RETURN_WINDOW_MS) {
        away = false;
        router.refresh();
        return;
      }
      away = false;
      const go = shouldAutoSync({
        prefs,
        ios: isIOS(navigator.userAgent, navigator.maxTouchPoints ?? 0),
        standalone: standalone(),
        online: navigator.onLine !== false,
        pathname: pathRef.current,
        now,
      });
      if (go) runSyncShortcut(now);
    };
    // Give the page a moment to render before leaving for Shortcuts.
    const first = setTimeout(check, 1200);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(first);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router]);

  return null;
}
