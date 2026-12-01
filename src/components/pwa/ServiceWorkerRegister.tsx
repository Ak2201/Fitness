"use client";

import { useEffect } from "react";

/** Registers /sw.js in production builds (in dev it would fight hot reloading). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Not fatal: the app works without it, just not offline.
    });
  }, []);
  return null;
}

/** Drops every cached page and file (called on sign-out so the next person on this device sees nothing). */
export async function clearOfflineCaches(): Promise<void> {
  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    navigator.serviceWorker?.controller?.postMessage({ type: "clear" });
  } catch {
    // Storage blocked (private mode): nothing was cached either.
  }
}
