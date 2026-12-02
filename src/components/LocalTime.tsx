"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * A time in the viewer's own time zone ("2 Dec, 16:08"). The server doesn't know that zone, so it renders
 * `fallback` and the browser fills in the time (no hydration mismatch).
 */
export function LocalTime({ iso, fallback = "…" }: { iso: string | null; fallback?: string }) {
  const label = useSyncExternalStore(
    subscribe,
    () => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "never"),
    () => (iso ? fallback : "never"),
  );
  return <>{label}</>;
}
