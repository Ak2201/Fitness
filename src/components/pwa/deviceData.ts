"use client";

import { removePushSubscription } from "@/app/(app)/more/reminders/actions";
import { clearQueue } from "@/lib/offline/store";
import { clearOfflineCaches } from "./ServiceWorkerRegister";

/**
 * Wipes what this phone keeps for the account that's leaving: its reminder subscription, sets waiting
 * to upload, and saved offline pages. Used by Log out and Delete my account.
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
  await clearQueue();
  await clearOfflineCaches();
}
