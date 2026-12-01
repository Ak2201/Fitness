"use client";

import { Timer, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatRest } from "@/lib/training/format";

/** Countdown shown after a set is saved. `endsAt` is a timestamp; null hides the timer. */
export function RestTimer({ endsAt, onAdjust, onClose }: { endsAt: number | null; onAdjust: (seconds: number) => void; onClose: () => void }) {
  // The clock is only read in the effect (never while rendering), so server rendering stays stable.
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (endsAt === null) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 250);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [endsAt]);

  if (endsAt === null || now === null) return null;
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const done = left === 0;

  return (
    <div
      role="timer"
      aria-live={done ? "assertive" : "off"}
      className="fixed inset-x-0 bottom-16 z-30 px-4 pb-[env(safe-area-inset-bottom)] md:bottom-4 md:left-60"
    >
      <div className={`mx-auto flex max-w-3xl items-center gap-3 rounded-2xl px-4 py-3 shadow-lg ${done ? "bg-emerald-600 text-white" : "bg-foreground text-background"}`}>
        <Timer className="size-5 shrink-0" aria-hidden />
        <p className="flex-1 font-medium tabular-nums">{done ? "Rest done. Next set!" : `Rest ${formatRest(left)}`}</p>
        {!done && (
          <Button size="sm" variant="secondary" onClick={() => onAdjust(30)}>
            +30s
          </Button>
        )}
        <Button size="icon-sm" variant="ghost" className="text-inherit hover:bg-white/10" onClick={onClose} aria-label="Close rest timer">
          <X aria-hidden />
        </Button>
      </div>
    </div>
  );
}
