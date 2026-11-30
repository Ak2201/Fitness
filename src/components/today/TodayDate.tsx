"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** Renders the viewer's local date (the server doesn't know the user's time zone). */
export function TodayDate() {
  const label = useSyncExternalStore(
    subscribe,
    () => new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }),
    () => "Today",
  );
  return <>{label}</>;
}
