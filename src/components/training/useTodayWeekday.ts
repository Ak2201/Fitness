"use client";

import { useSyncExternalStore } from "react";
import { isoWeekday } from "@/lib/training/schedule";

const subscribe = () => () => {};

/** The viewer's local ISO weekday (1 = Monday … 7 = Sunday); null during server render. */
export function useTodayWeekday(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => isoWeekday(new Date()),
    () => null,
  );
}
