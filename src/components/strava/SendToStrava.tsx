"use client";

import { Check, ExternalLink, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { sendWorkoutToStravaAction } from "@/app/(app)/more/connections/actions";
import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status";

const PENDING = -1; // STRAVA_PENDING in src/lib/strava/activity.ts (kept here so this client file imports no server code)
const CHECKS = 3;
const CHECK_MS = 4000;

/**
 * "Send to Strava" on a finished workout. Shows a link once it's there. While a background upload is running (just
 * finished with auto-upload on, or another tap in flight) it re-checks a few times instead of offering a second send;
 * the server also refuses to send a workout twice.
 */
export function SendToStrava({ workoutId, activityId, canUpload, autoUploading }: { workoutId: string; activityId: number | null; canUpload: boolean; autoUploading: boolean }) {
  const router = useRouter();
  const [sentId, setSentId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checks, setChecks] = useState(0);
  const [pending, start] = useTransition();
  const id = sentId ?? (activityId && activityId > 0 ? activityId : null);
  const waiting = id === null && (activityId === PENDING || autoUploading) && checks < CHECKS;

  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => {
      setChecks((n) => n + 1);
      router.refresh();
    }, CHECK_MS);
    return () => clearTimeout(t);
  }, [waiting, checks, router]);

  const send = () =>
    start(async () => {
      setError(null);
      try {
        const r = await sendWorkoutToStravaAction({ workoutId });
        if (!r.ok) return setError(r.error);
        setSentId(r.activityId ?? null);
        router.refresh();
      } catch {
        setError("No connection. Try again when you have signal.");
      }
    });

  return (
    <section aria-labelledby="strava-send-heading" className="grid gap-2 rounded-2xl border border-border/70 bg-card p-4 shadow-card">
      <h2 id="strava-send-heading" className="text-base font-semibold">
        Strava
      </h2>
      {id !== null ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm" role="status">
            <Check className="size-4 shrink-0 text-success-text" aria-hidden /> This workout is on Strava.
          </p>
          <a
            href={`https://www.strava.com/activities/${id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-text underline-offset-4 hover:underline"
          >
            View on Strava <ExternalLink className="size-4" aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>
      ) : waiting || activityId === PENDING ? (
        <p className="text-sm text-muted-foreground" role="status">
          {waiting ? "Sending to Strava…" : "Still sending to Strava. Check back in a few minutes."}
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">Add this workout to your Strava account as a weight-training activity.</p>
          {error && (
            <StatusMessage tone="error" role="alert">
              {error}
            </StatusMessage>
          )}
          <Button variant="tonal" onClick={send} disabled={pending || !canUpload} className="w-full min-[30rem]:w-fit">
            <Send aria-hidden /> {pending ? "Sending…" : "Send to Strava"}
          </Button>
          {!canUpload && <p className="text-[13px] leading-[18px] text-muted-foreground">Connect Strava again under More → Connections and allow uploads.</p>}
        </>
      )}
    </section>
  );
}
