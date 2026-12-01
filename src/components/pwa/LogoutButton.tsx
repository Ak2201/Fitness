"use client";

import { LogOut } from "lucide-react";
import { useState, useTransition } from "react";
import { logOut } from "@/app/(auth)/actions";
import { removePushSubscription } from "@/app/(app)/more/reminders/actions";
import { loadQueue, clearQueue } from "@/lib/offline/store";
import { clearOfflineCaches } from "./ServiceWorkerRegister";

/**
 * Logs out, turns off this phone's reminders, and wipes what it keeps for offline use (saved pages, sets waiting to upload),
 * so the next person on the device sees nothing. Warns first if sets haven't uploaded yet.
 */
export function LogoutButton() {
  const [waiting, setWaiting] = useState<number | null>(null);
  const [pending, start] = useTransition();

  const leave = () =>
    start(async () => {
      // Stop this phone's reminders: they belong to the account that's leaving.
      try {
        const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager.getSubscription();
        if (sub) {
          await removePushSubscription({ endpoint: sub.endpoint });
          await sub.unsubscribe();
        }
      } catch {
        // No push support or offline: nothing to clean up here.
      }
      await clearQueue();
      await clearOfflineCaches();
      await logOut();
    });

  const tryLeave = () =>
    start(async () => {
      const n = (await loadQueue()).length;
      if (n > 0) setWaiting(n);
      else leave();
    });

  if (waiting !== null) {
    return (
      <div role="alertdialog" aria-labelledby="logout-q" className="grid gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-4">
        <p id="logout-q" className="text-sm font-medium">
          {waiting} {waiting === 1 ? "set hasn't" : "sets haven't"} uploaded yet. Logging out deletes {waiting === 1 ? "it" : "them"} from this phone.
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={() => setWaiting(null)} className="h-10 flex-1 rounded-lg border bg-background text-sm font-medium">
            Stay logged in
          </button>
          <button type="button" onClick={leave} disabled={pending} className="h-10 flex-1 rounded-lg bg-destructive text-sm font-medium text-white">
            Log out anyway
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={tryLeave}
      disabled={pending}
      className="flex w-full items-center gap-3 rounded-xl border bg-card px-4 py-3.5 text-left text-sm font-medium text-destructive transition-colors hover:bg-destructive/5"
    >
      <LogOut className="size-5" aria-hidden /> {pending ? "Logging out…" : "Log out"}
    </button>
  );
}
