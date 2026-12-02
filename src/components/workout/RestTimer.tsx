"use client";

import { Minus, Plus, SkipForward } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatRest } from "@/lib/training/format";
import { beep } from "@/lib/workouts/beep";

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
export function RestTimer({ rest, onAdjust, onClose }: { rest: RestState | null; onAdjust: (seconds: number) => void; onClose: () => void }) {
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

  const left = rest && now !== null ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : null;
  const done = left === 0;

  useEffect(() => {
    if (!done || !rest || buzzed.current === rest.endsAt) return;
    buzzed.current = rest.endsAt;
    // Only beep if the rest ended just now, not when the phone is unlocked long after it ended.
    if (Date.now() - rest.endsAt < 5000) beep();
    try {
      navigator.vibrate?.([200, 100, 200]);
    } catch {
      // Vibration isn't available everywhere; the colour change is the main signal.
    }
  }, [done, rest]);

  if (rest === null || left === null) return null;
  const progress = rest.totalSeconds > 0 ? Math.min(1, left / rest.totalSeconds) : 0;
  const R = 18;
  const C = 2 * Math.PI * R;

  return (
    <div className="fixed inset-x-0 bottom-16 z-30 px-3 pb-[env(safe-area-inset-bottom)] md:bottom-4 md:left-60">
      <div
        role="timer"
        aria-live={done ? "assertive" : "off"}
        aria-label={done ? "Rest done" : `Rest ${formatRest(left)} left`}
        className={`animate-slide-up mx-auto flex max-w-3xl items-center gap-3 rounded-2xl px-3 py-2.5 shadow-xl transition-colors duration-300 ${
          done ? "bg-emerald-600 text-white" : "bg-neutral-900 text-white ring-1 ring-white/10 dark:bg-neutral-800"
        }`}
      >
        <svg viewBox="0 0 44 44" className="size-11 shrink-0 -rotate-90" aria-hidden>
          <circle cx="22" cy="22" r={R} fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="4" />
          <circle
            cx="22"
            cy="22"
            r={R}
            fill="none"
            stroke={done ? "currentColor" : "var(--brand)"}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - progress)}
            className="transition-[stroke-dashoffset] duration-300 ease-linear"
          />
        </svg>
        <div className="min-w-0 flex-1">
          <p className="text-lg leading-tight font-semibold tabular-nums">{done ? "Rest done. Go!" : formatRest(left)}</p>
          {rest.next && <p className="truncate text-xs opacity-75">{rest.next}</p>}
        </div>
        {!done && (
          <>
            <button type="button" onClick={() => onAdjust(-15)} className="grid h-10 min-w-10 place-items-center rounded-xl bg-white/10 px-2 text-sm font-medium active:scale-95" aria-label="15 seconds less">
              <span className="flex items-center">
                <Minus className="size-3.5" aria-hidden />
                15
              </span>
            </button>
            <button type="button" onClick={() => onAdjust(15)} className="grid h-10 min-w-10 place-items-center rounded-xl bg-white/10 px-2 text-sm font-medium active:scale-95" aria-label="15 seconds more">
              <span className="flex items-center">
                <Plus className="size-3.5" aria-hidden />
                15
              </span>
            </button>
          </>
        )}
        <button type="button" onClick={onClose} className="grid h-10 place-items-center rounded-xl bg-white/15 px-3 text-sm font-semibold active:scale-95" aria-label={done ? "Close rest timer" : "Skip rest"}>
          {done ? "OK" : <SkipForward className="size-4" aria-hidden />}
        </button>
      </div>
    </div>
  );
}
