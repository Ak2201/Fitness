"use client";

import { useState } from "react";
import { displayWeight, formatNumber, type WeightUnit } from "@/lib/units";
import { platesPerSide, sortPlates } from "@/lib/workouts/plates";
import { cn } from "@/lib/utils";
import { usePlateKit } from "./PlateSettings";
import { Sheet } from "./Sheet";

/** Plate look by size rank (heaviest first), so kg and lb plates share the same colours. */
const PLATE_STYLE = [
  "h-24 bg-destructive",
  "h-24 bg-(--viz-series-1)",
  "h-20 bg-warning",
  "h-16 bg-success",
  "h-12 bg-card ring-1 ring-border-strong/60 ring-inset",
  "h-10 bg-foreground/80",
  "h-8 bg-muted-foreground",
];

/**
 * Which plates to load on each side of the bar for a total weight (in the user's unit). Uses the user's own plates and
 * bars (More → Workout settings) when given as props or by a PlateSettingsProvider above, else the standard set.
 */
export function PlatesSheet({
  open,
  onClose,
  weightKg,
  unit = "kg",
  plates: platesProp,
  bars: barsProp,
}: {
  open: boolean;
  onClose: () => void;
  weightKg: number;
  unit?: WeightUnit;
  plates?: readonly number[];
  bars?: readonly number[];
}) {
  const kit = usePlateKit(unit);
  const plates = sortPlates(platesProp?.length ? platesProp : kit.plates);
  const bars = barsProp?.length ? barsProp : kit.bars;
  const [bar, setBar] = useState(bars[0]);
  const total = displayWeight(weightKg, unit);
  const load = platesPerSide(total, bar, plates);
  return (
    <Sheet open={open} onClose={onClose} title={`Plates for ${formatNumber(total)} ${unit}`} description="Load these on each side of the bar.">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Bar weight">
        {bars.map((b) => (
          <button
            key={b}
            type="button"
            onClick={() => setBar(b)}
            aria-pressed={bar === b}
            className={cn(
              "h-11 min-w-[30%] flex-1 rounded-lg border text-sm font-medium tabular-nums transition-colors duration-(--dur-fast) active:scale-[0.98]",
              bar === b ? "border-transparent bg-foreground text-background" : "border-border-strong/40 bg-card hover:bg-surface-2",
            )}
          >
            {b === 0 ? "No bar" : `${formatNumber(b)} ${unit} bar`}
          </button>
        ))}
      </div>
      {load.remainderKg < 0 ? (
        <p className="text-sm">That&apos;s lighter than the bar. Use a lighter bar or dumbbells.</p>
      ) : (
        <>
          <div className="flex h-28 items-center justify-center gap-1 overflow-hidden rounded-xl bg-surface-2 px-3" aria-hidden>
            <div className="h-3 w-16 rounded-l bg-muted-foreground/60" />
            {load.perSide.map((p, i) => (
              <div key={i} className={cn("w-4 rounded-sm", PLATE_STYLE[Math.min(plates.indexOf(p), PLATE_STYLE.length - 1)] ?? "h-8 bg-muted-foreground")} />
            ))}
            <div className="h-3 w-6 rounded-r bg-muted-foreground/60" />
          </div>
          <p className="text-center text-base font-semibold tabular-nums">
            {load.perSide.length ? `Each side: ${load.perSide.map((p) => formatNumber(p)).join(" + ")} ${unit}` : "Just the bar"}
          </p>
          {load.remainderKg > 0 && (
            <p className="text-center text-sm text-muted-foreground">
              {formatNumber(load.remainderKg)} {unit} can&apos;t be made with your plates.
            </p>
          )}
        </>
      )}
    </Sheet>
  );
}
