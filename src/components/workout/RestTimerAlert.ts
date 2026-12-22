"use client";

import { useEffect } from "react";
import { logFailure } from "@/lib/log";
import { createRestAlertSync, type RestAlertSync } from "@/lib/rest-alerts/sync";
import { loadAnyRest, REST_EVENT } from "@/lib/workouts/restStore";

const ENDPOINT = "/api/workout/rest-alert";
const TIMEOUT_MS = 8000;
const SUBSCRIPTION_WAIT_MS = 1500;

/**
 * This browser's push subscription endpoint, so the server alerts only this device. Undefined when there is none or
 * the service worker isn't ready within a moment (the server then alerts every device, as before). Never throws.
 */
export async function currentPushEndpoint(): Promise<string | undefined> {
  try {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<undefined>((resolve) => (timer = setTimeout(() => resolve(undefined), SUBSCRIPTION_WAIT_MS)));
    const reg = await Promise.race([navigator.serviceWorker.ready, timeout]);
    clearTimeout(timer);
    const sub = await reg?.pushManager?.getSubscription();
    return typeof sub?.endpoint === "string" && sub.endpoint ? sub.endpoint : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Sets (seconds) or clears (null) the server's rest-over alert. Resolves to whether it worked; never throws and never
 * waits longer than a few seconds, so it can't hold up the logger on bad signal.
 */
export async function sendRestAlert(seconds: number | null): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  const signal = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(TIMEOUT_MS) : undefined;
  try {
    const endpoint = seconds === null ? undefined : await currentPushEndpoint();
    const body = endpoint ? { seconds, endpoint } : { seconds };
    const res =
      seconds === null
        ? await fetch(ENDPOINT, { method: "DELETE", signal })
        : await fetch(ENDPOINT, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
    // 409: the setting was switched off on another device; nothing to report.
    if (!res.ok && res.status !== 409) logFailure("rest-alert", seconds === null ? "clear" : "set", { status: res.status });
    return res.ok;
  } catch (e) {
    logFailure("rest-alert", "send", e);
    return false;
  }
}

/** Whether this browser has a push subscription (notifications turned on in More → Reminders on this device). */
export async function hasPushSubscription(): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return false;
    const reg = await navigator.serviceWorker.getRegistration();
    return Boolean(await reg?.pushManager?.getSubscription());
  } catch {
    return false;
  }
}

// One per tab, so leaving and coming back to the workout screen doesn't resend the same alert.
let shared: RestAlertSync | null = null;
const sharedSync = () => (shared ??= createRestAlertSync({ send: sendRestAlert }));

/**
 * Keeps the rest-over push (Workout settings → "Rest alert on lock screen") in step with the rest timer: set while a
 * rest runs on a device that can get pushes; moved by ±15; cleared by Skip, by finishing or discarding the workout
 * (the stored rest is removed) and by leaving the workout screen. When rest ends with the app on screen it's cleared
 * too, since the app beeps itself; with the phone locked it's left alone so the push arrives. Fire and forget.
 */
export function useRestAlert(
  rest: { endsAt: number } | null,
  done: boolean,
  enabled: boolean,
  deps: { sync?: RestAlertSync; hasSubscription?: () => Promise<boolean> } = {},
): void {
  const sync = deps.sync ?? sharedSync();
  const hasSubscription = deps.hasSubscription ?? hasPushSubscription;
  const endsAt = rest?.endsAt ?? null;

  useEffect(() => {
    if (!enabled) return;
    if (endsAt === null) return sync.set(null);
    if (done) {
      if (document.visibilityState === "visible") sync.set(null);
      return;
    }
    let current = true;
    void hasSubscription().then((ok) => {
      if (current) sync.set(ok ? endsAt : null);
    });
    return () => {
      current = false;
    };
  }, [enabled, endsAt, done, sync, hasSubscription]);

  useEffect(() => {
    if (!enabled) return;
    const onStore = () => {
      if (loadAnyRest() === null) sync.set(null);
    };
    window.addEventListener(REST_EVENT, onStore);
    return () => {
      window.removeEventListener(REST_EVENT, onStore);
      sync.set(null);
    };
  }, [enabled, sync]);
}
