"use client";

import { useState } from "react";
import { platesPerSide } from "@/lib/workouts/plates";
import { cn } from "@/lib/utils";
import { Sheet } from "./Sheet";

const PLATE_STYLE: Record<number, string> = {
  25: "h-24 bg-red-600",
  20: "h-24 bg-blue-600",
  15: "h-20 bg-amber-400",
  10: "h-16 bg-emerald-600",
  5: "h-12 bg-zinc-200 dark:bg-zinc-300",
  2.5: "h-10 bg-zinc-700",
  1.25: "h-8 bg-zinc-400",
};

/** Which plates to load on each side of the bar for a total weight. */
export function PlatesSheet({ open, onClose, weightKg }: { open: boolean; onClose: () => void; weightKg: number }) {
  const [bar, setBar] = useState(20);
  const load = platesPerSide(weightKg, bar);
  return (
    <Sheet open={open} onClose={onClose} title={`Plates for ${weightKg} kg`} description="Load these on each side of the bar.">
      <div className="flex gap-2" role="group" aria-label="Bar weight">
        {[20, 15, 10].map((b) => (
          <button
            key={b}
            type="button"
            onClick={() => setBar(b)}
            aria-pressed={bar === b}
            className={cn("h-9 flex-1 rounded-lg border text-sm font-medium", bar === b && "border-primary bg-primary text-primary-foreground")}
          >
            {b} kg bar
          </button>
        ))}
      </div>
      {load.remainderKg < 0 ? (
        <p className="text-sm">That&apos;s lighter than the bar. Use a lighter bar or dumbbells.</p>
      ) : (
        <>
          <div className="flex h-28 items-center justify-center gap-1 rounded-xl bg-muted/50 px-3" aria-hidden>
            <div className="h-3 w-16 rounded-l bg-zinc-400" />
            {load.perSide.map((p, i) => (
              <div key={i} className={cn("w-4 rounded-sm", PLATE_STYLE[p] ?? "h-8 bg-zinc-400")} />
            ))}
            <div className="h-3 w-6 rounded-r bg-zinc-400" />
          </div>
          <p className="text-center text-base font-medium tabular-nums">
            {load.perSide.length ? `Each side: ${load.perSide.join(" + ")} kg` : "Just the bar"}
          </p>
          {load.remainderKg > 0 && (
            <p className="text-center text-sm text-muted-foreground">{load.remainderKg} kg can&apos;t be made with standard plates.</p>
          )}
        </>
      )}
    </Sheet>
  );
}
