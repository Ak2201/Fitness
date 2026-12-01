"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

let assetsSent = false;

/**
 * In-app navigation only fetches page data, not the whole page. On the pages you need at the gym,
 * ask the service worker to keep a full copy, so they open even after the app was closed offline.
 * The service worker decides which pages qualify.
 */
export function KeepOffline() {
  const pathname = usePathname();
  useEffect(() => {
    const sw = typeof navigator !== "undefined" ? navigator.serviceWorker?.controller : null;
    if (!sw || navigator.onLine === false) return;
    const t = setTimeout(() => {
      sw.postMessage({ type: "save-page", url: pathname });
      if (!assetsSent) {
        // Scripts and styles loaded before the worker took over: hand it the list once per visit.
        assetsSent = true;
        const urls = performance
          .getEntriesByType("resource")
          .map((e) => e.name)
          .filter((u) => u.startsWith(`${location.origin}/_next/static/`));
        sw.postMessage({ type: "save-assets", urls });
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [pathname]);
  return null;
}
