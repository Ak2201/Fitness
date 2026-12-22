import type { InstallHint } from "@/lib/pwa/install";

/** Whether this device can get the rest-over push (same states as More → Reminders → This phone). */
export type PushDeviceState = "on" | "off" | "denied" | "install" | "unsupported";

export function pushDeviceState({
  hasPushApis,
  permission,
  subscribed,
  hint,
}: {
  /** serviceWorker, PushManager and Notification all exist in this browser. */
  hasPushApis: boolean;
  permission: "default" | "granted" | "denied";
  subscribed: boolean;
  hint: InstallHint;
}): PushDeviceState {
  if (!hasPushApis) return hint === "ios-safari" || hint === "ios-other" ? "install" : "unsupported";
  if (permission === "denied") return "denied";
  return subscribed ? "on" : "off";
}
