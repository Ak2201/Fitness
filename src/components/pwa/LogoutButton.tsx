"use client";

import { LogOut } from "lucide-react";
import { useState, useTransition } from "react";
import { logOut } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
      <Card variant="tint" tone="danger" role="alertdialog" aria-labelledby="logout-q" className="gap-3">
        <p id="logout-q" className="text-sm font-medium text-foreground">
          {waiting} {waiting === 1 ? "set hasn't" : "sets haven't"} uploaded yet. Logging out deletes {waiting === 1 ? "it" : "them"} from this phone.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" className="flex-1" onClick={() => setWaiting(null)}>
            Stay logged in
          </Button>
          <Button type="button" variant="destructive-solid" className="flex-1" onClick={leave} disabled={pending}>
            Log out anyway
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Button type="button" variant="outline" size="lg" onClick={tryLeave} disabled={pending} className="w-full text-danger-text">
      <LogOut aria-hidden /> {pending ? "Uploading and logging out…" : "Log out"}
    </Button>
  );
}
