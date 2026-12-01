"use client";

import { removePushSubscription } from "@/app/(app)/more/reminders/actions";
import { clearPrefs } from "@/components/health/syncStore";
import { clearQueue } from "@/lib/offline/store";
import { clearOfflineCaches } from "./ServiceWorkerRegister";

/**
 * Wipes what this phone keeps for the account that's leaving: its reminder subscription, sets waiting
 * to upload, saved offline pages, and its Health-sync settings. Used by Log out and Delete my account.
 */
export async function clearDeviceData({ tellServer }: { tellServer: boolean }): Promise<void> {
  try {
    const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager.getSubscription();
    if (sub) {
      if (tellServer) await removePushSubscription({ endpoint: sub.endpoint });
      await sub.unsubscribe();
    }
  } catch {
    // No push support or offline: nothing to clean up here.
  }
  clearPrefs();
  await clearQueue();
  await clearOfflineCaches();
}
