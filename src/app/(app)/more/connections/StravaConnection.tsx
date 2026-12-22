"use client";

import { Activity, Link2, Unlink } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status";
import type { StravaStatus } from "@/lib/strava/service.server";
import { cn } from "@/lib/utils";
import { caption, cardSection } from "../styles";
import { disconnectStravaAction, importStravaAction, setStravaAutoUploadAction } from "./actions";

type Connection = StravaStatus["connection"];
const OFFLINE = "No connection. Try again when you have signal.";

/** What is sent, in plain words, shown before connecting and while connected. */
function WhatIsSent() {
  return (
    <ul className={cn(caption, "grid list-disc gap-1 pl-5")}>
      <li>Each workout you send: its name, start time, duration, and the exercises with their best sets.</li>
      <li>Never your body weight, food, measurements or photos.</li>
      <li>Your Strava password never comes to FitPlan, and you can disconnect at any time.</li>
    </ul>
  );
}

export function StravaConnection({ connection }: { connection: Connection }) {
  const switchId = useId();
  const [autoUpload, setAutoUpload] = useState(connection?.autoUpload ?? false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();

  if (!connection) {
    return (
      <section aria-labelledby="strava-heading" className={cardSection}>
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted-foreground" aria-hidden>
            <Activity className="size-5" />
          </span>
          <h2 id="strava-heading" className="text-base font-semibold">
            Strava
          </h2>
        </div>
        <p>Send finished workouts to your Strava account, one at a time or automatically.</p>
        <WhatIsSent />

        {/* A plain link, not a form: the server redirects to Strava, and no prefetch should start the flow. */}
        <a href="/api/strava/connect" className={cn(buttonVariants({ variant: "default", size: "lg" }), "w-full")}>
          <Link2 aria-hidden /> Connect Strava
        </a>
      </section>
    );
  }

  const toggle = (on: boolean) => {
    setAutoUpload(on);
    setMessage(null);
    start(async () => {
      try {
        const r = await setStravaAutoUploadAction({ on });
        if (!r.ok) {
          setAutoUpload(!on);
          setMessage({ ok: false, text: r.error });
        } else setMessage({ ok: true, text: on ? "New workouts will go to Strava when you finish them." : "Auto-upload is off." });
      } catch {
        setAutoUpload(!on);
        setMessage({ ok: false, text: OFFLINE });
      }
    });
  };

  const importActivities = () =>
    start(async () => {
      setMessage(null);
      try {
        const r = await importStravaAction();
        if (!r.ok) setMessage({ ok: false, text: r.error });
        else
          setMessage({
            ok: true,
            text: `${r.added ? `Added ${r.added} ${r.added === 1 ? "activity" : "activities"}` : "No new activities"} from the last 30 days.${r.partial ? " Try again later for the rest." : ""}`,
          });
      } catch {
        setMessage({ ok: false, text: OFFLINE });
      }
    });

  const disconnect = () =>
    start(async () => {
      setMessage(null);
      try {
        const r = await disconnectStravaAction();
        if (!r.ok) setMessage({ ok: false, text: r.error });
        else setConfirming(false);
      } catch {
        setMessage({ ok: false, text: OFFLINE });
      }
    });

  return (
    <section aria-labelledby="strava-heading" className={cardSection}>
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-success-soft text-success-text" aria-hidden>
          <Activity className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="strava-heading" className="text-base font-semibold">
            Strava
          </h2>
          <p className={caption}>Connected</p>
        </div>
      </div>

      {!connection.canUpload && (
        <StatusMessage tone="warning">Strava didn&apos;t give permission to add activities. Disconnect and connect again, and allow uploads.</StatusMessage>
      )}

      <label htmlFor={switchId} className="flex min-h-12 cursor-pointer items-center gap-3 py-1">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] leading-5 font-medium">Send workouts automatically</span>
          <span className={cn("block", caption)}>When you finish a workout, it goes to Strava. You can also send any finished workout from its summary.</span>
        </span>
        <input
          id={switchId}
          type="checkbox"
          role="switch"
          checked={autoUpload}
          disabled={pending || !connection.canUpload}
          onChange={(e) => toggle(e.target.checked)}
          className="size-6 shrink-0 rounded-[6px] accent-(--brand)"
        />
      </label>

      <WhatIsSent />

      <Button variant="secondary" onClick={importActivities} disabled={pending}>
        Import my last 30 days of activities
      </Button>

      {message && (
        <StatusMessage tone={message.ok ? "success" : "error"} role={message.ok ? "status" : "alert"}>
          {message.text}
        </StatusMessage>
      )}

      {confirming ? (
        <Card variant="tint" tone="danger" role="alertdialog" aria-labelledby="strava-disconnect-q" className="gap-3">
          <p id="strava-disconnect-q" className="text-sm font-medium">
            Disconnect Strava? FitPlan stops sending workouts. Activities already on Strava stay there.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={() => setConfirming(false)} disabled={pending}>
              Keep it
            </Button>
            <Button variant="destructive-solid" onClick={disconnect} disabled={pending}>
              {pending ? "Disconnecting…" : "Disconnect"}
            </Button>
          </div>
        </Card>
      ) : (
        <Button variant="destructive" onClick={() => setConfirming(true)} disabled={pending}>
          <Unlink aria-hidden /> Disconnect Strava
        </Button>
      )}
    </section>
  );
}
