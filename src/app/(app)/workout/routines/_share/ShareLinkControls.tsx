"use client";

import { useRef, useState, useTransition } from "react";
import { Copy, Link2, Link2Off, RefreshCw, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusMessage } from "@/components/ui/status";
import { createRoutineShare, stopRoutineShare } from "../share-actions";

type Notice = { tone: "success" | "error"; text: string } | null;

/**
 * "Share link" on a routine. Only the link's hash is stored, so the link itself is shown once, right after it
 * is made (copy it then). Later visits show that sharing is on, with "New link" and "Stop sharing".
 */
export function ShareLinkControls({ routineId, initiallyShared }: { routineId: string; initiallyShared: boolean }) {
  const [shared, setShared] = useState(initiallyShared);
  const [url, setUrl] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, start] = useTransition();
  const field = useRef<HTMLInputElement>(null);

  const makeLink = () =>
    start(async () => {
      setNotice(null);
      const r = await createRoutineShare({ routineId });
      if (!r.ok) return setNotice({ tone: "error", text: r.error });
      setShared(true);
      setUrl(`${window.location.origin}${r.path}`);
    });

  const stop = () =>
    start(async () => {
      setNotice(null);
      const r = await stopRoutineShare({ routineId });
      if (!r.ok) return setNotice({ tone: "error", text: r.error });
      setShared(false);
      setUrl(null);
      setNotice({ tone: "success", text: "Sharing stopped. The link no longer works." });
    });

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setNotice({ tone: "success", text: "Link copied." });
    } catch {
      field.current?.select();
      setNotice({ tone: "error", text: "Couldn't copy. The link is selected: copy it yourself." });
    }
  };

  const nativeShare = async () => {
    if (!url) return;
    try {
      await navigator.share({ title: "A routine for you", url });
    } catch {
      // Closing the share sheet is not an error worth showing.
    }
  };
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <div className="grid gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-card">
      {!shared && (
        <>
          <p className="text-sm text-muted-foreground">Anyone with the link can see this routine&apos;s exercises, sets and reps, and save a copy. Weights and notes aren&apos;t included, and your workouts, stats and other routines stay private.</p>
          <Button type="button" variant="secondary" onClick={makeLink} disabled={pending} className="w-full">
            <Link2 aria-hidden /> Share link
          </Button>
        </>
      )}

      {shared && url && (
        <>
          <div className="grid gap-1.5">
            <Label htmlFor="routine-share-url">Share link</Label>
            <Input id="routine-share-url" ref={field} readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="font-mono" />
            <p className="text-[13px] leading-[18px] text-muted-foreground">Copy it now: for your privacy it is only shown once.</p>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
            <Button type="button" onClick={copy}>
              <Copy aria-hidden /> Copy link
            </Button>
            {canShare && (
              <Button type="button" variant="secondary" onClick={nativeShare}>
                <Share2 aria-hidden /> Share…
              </Button>
            )}
          </div>
        </>
      )}

      {shared && !url && (
        <>
          <p className="text-sm text-muted-foreground">Sharing is on. The link was shown when you made it. Make a new link to copy it again; the old one then stops working.</p>
          <Button type="button" variant="secondary" onClick={makeLink} disabled={pending} className="w-full">
            <RefreshCw aria-hidden /> New link
          </Button>
        </>
      )}

      {shared && (
        <Button type="button" variant="destructive" onClick={stop} disabled={pending} className="w-full">
          <Link2Off aria-hidden /> Stop sharing
        </Button>
      )}

      <div aria-live="polite">{notice && <StatusMessage tone={notice.tone}>{notice.text}</StatusMessage>}</div>
    </div>
  );
}
