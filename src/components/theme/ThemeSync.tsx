"use client";

import { useEffect } from "react";
import { subscribeTheme } from "./themeStore";

/** Keeps "System" in step when the phone switches between light and dark while the app is open. */
export function ThemeSync() {
  useEffect(() => subscribeTheme(() => {}), []);
  return null;
}
