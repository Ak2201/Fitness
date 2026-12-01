"use client";

import { LogOut } from "lucide-react";
import { useState, useTransition } from "react";
import { logOut } from "@/app/(auth)/actions";
import { saveSet } from "@/app/(app)/workout/actions";
import { uploadBeforeLeaving } from "@/lib/offline/outbox";
import { loadQueue, saveQueue } from "@/lib/offline/store";
import type { SaveSetInput } from "@/lib/validation/workout";
import { clearDeviceData } from "./deviceData";

/**
 * Logs out, turns off this phone's reminders, and wipes what it keeps for offline use (saved pages, sets waiting to upload),
 * so the next person on the device sees nothing. Sets still waiting on the phone are uploaded first; it only warns
 * about the ones that still can't be uploaded (no signal, or the server refused them).
 */
const sendSet = async (input: SaveSetInput) => {
  const r = await saveSet(input);
  return r.ok ? { ok: true as const, id: r.id } : { ok: false as const, error: r.error };
};

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

export function LogoutButton() {
  const [waiting, setWaiting] = useState<number | null>(null);
  const [pending, start] = useTransition();

  const leave = () =>
    start(async () => {
      await clearDeviceData({ tellServer: true });
      await logOut();
    });

  const tryLeave = () =>
    start(async () => {
      const queued = await loadQueue();
      if (queued.length === 0) return leave();
      const left = await uploadBeforeLeaving(queued, (i) => withTimeout(sendSet(i), 8000));
      await saveQueue(left);
      if (left.length > 0) setWaiting(left.length);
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
      <LogOut className="size-5" aria-hidden /> {pending ? "Uploading and logging out…" : "Log out"}
    </button>
  );
}
