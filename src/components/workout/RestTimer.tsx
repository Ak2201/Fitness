"use client";

import { Minus, Plus, SkipForward } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatRest } from "@/lib/training/format";
import { cn } from "@/lib/utils";
import { beep } from "@/lib/workouts/beep";
import { useRestAlert } from "./RestTimerAlert";

export interface RestState {
  endsAt: number;
  totalSeconds: number;
  /** e.g. "Next: Bench Press set 3 · 62.5 kg × 9" */
  next?: string;
}

/**
 * Rest countdown bar shown after a set is ticked: a progress ring, −15 s / +15 s, and Skip.
 * When the rest is over it beeps and vibrates once (where supported; iPhone Safari can't vibrate).
 * The countdown is worked out from the end time, so it's right again the moment the phone is unlocked.
 * The clock is only read in effects.
 */
export function RestTimer({
  rest,
  onAdjust,
  onClose,
  sound = true,
  vibration = true,
  alertPush = false,
}: {
  rest: RestState | null;
  onAdjust: (seconds: number) => void;
  onClose: () => void;
  /** Workout settings: beep and/or vibrate when the rest is over. */
  sound?: boolean;
  vibration?: boolean;
  /** Workout settings: also send a push when rest ends, for when the phone is locked (see RestTimerAlert). */
  alertPush?: boolean;
}) {
  const [now, setNow] = useState<number | null>(null);
  const buzzed = useRef<number | null>(null);

  useEffect(() => {
    if (rest === null) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 250);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [rest]);

  // The dock mark (bottom-stack contract) is set while this screen is really shown: Next keeps a page it has left
  // mounted but hidden (effects cleaned up), and a hidden mark would still reserve the dock's space elsewhere.
  const dock = useRef<HTMLDivElement>(null);
  const shown = rest !== null && now !== null;
  useEffect(() => {
    const el = dock.current;
    if (!el) return;
    el.setAttribute("data-dock", "");
    return () => el.removeAttribute("data-dock");
  }, [shown]);

  const left = rest && now !== null ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : null;
  const done = left === 0;
  useRestAlert(rest, done, alertPush);

  useEffect(() => {
    if (!done || !rest || buzzed.current === rest.endsAt) return;
    buzzed.current = rest.endsAt;
    // Only beep if the rest ended just now, not when the phone is unlocked long after it ended.
    if (sound && Date.now() - rest.endsAt < 5000) beep();
    if (!vibration) return;
    try {
      navigator.vibrate?.([200, 100, 200]);
    } catch {
      // Vibration isn't available everywhere; the colour change is the main signal.
    }
  }, [done, rest, sound, vibration]);

  if (rest === null || left === null) return null;
  const progress = rest.totalSeconds > 0 ? Math.min(1, left / rest.totalSeconds) : 0;
  const R = 17;
  const C = 2 * Math.PI * R;

  return (
    // The dock (bottom-stack contract, spec 4.16): one floating bar above where the tab bar would be.
    <div ref={dock} data-dock className="fixed inset-x-3 bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+0.5rem)] z-30 md:right-4 md:left-[15.75rem]">
      <div
        role="timer"
        aria-live={done ? "assertive" : "off"}
        aria-label={done ? "Rest done" : `Rest ${formatRest(left)} left`}
        className="animate-slide-up mx-auto flex h-16 max-w-3xl items-center gap-3 rounded-3xl bg-foreground pr-2.5 pl-3 text-background shadow-raised"
      >
        <svg viewBox="0 0 40 40" className={cn("size-10 shrink-0 -rotate-90", done && "animate-set-pop")} aria-hidden>
          <circle cx="20" cy="20" r={R} fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="4" />
          <circle
            cx="20"
            cy="20"
            r={R}
            fill="none"
            stroke={done ? "var(--success)" : "var(--brand)"}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={done ? 0 : C * (1 - progress)}
            className="transition-[stroke-dashoffset] duration-(--dur-slow) ease-linear"
          />
        </svg>
        <div className="min-w-0 flex-1">
          <p className={cn("truncate leading-tight font-bold tabular-nums", done ? "text-base" : "text-xl")}>{done ? "Rest done. Go!" : formatRest(left)}</p>
          {rest.next && <p className="truncate text-[13px] leading-[18px] text-background/70">{rest.next}</p>}
        </div>
        {!done && (
          <>
            <Button type="button" variant="secondary" size="icon" onClick={() => onAdjust(-15)} className="gap-0 rounded-full text-sm tabular-nums" aria-label="15 seconds less">
              <Minus className="size-3" aria-hidden />
              15
            </Button>
            <Button type="button" variant="secondary" size="icon" onClick={() => onAdjust(15)} className="gap-0 rounded-full text-sm tabular-nums" aria-label="15 seconds more">
              <Plus className="size-3" aria-hidden />
              15
            </Button>
          </>
        )}
        <Button type="button" variant="secondary" size="icon" onClick={onClose} className="rounded-full text-sm" aria-label={done ? "Close rest timer" : "Skip rest"}>
          {done ? "OK" : <SkipForward className="size-4" aria-hidden />}
        </Button>
      </div>
    </div>
  );
}
