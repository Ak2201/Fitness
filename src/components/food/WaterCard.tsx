"use client";

import { Check, Droplet, Minus, Plus, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { addWater, setWaterGoal, undoWater } from "@/app/(app)/food/actions";
import { Button } from "@/components/ui/button";
import { IconTile } from "@/components/ui/icon-tile";
import { ProgressBar } from "@/components/ui/progress";
import { Sheet } from "@/components/workout/Sheet";
import { formatWater, GLASS_ML, WATER_GOAL_CHOICES, waterDay } from "@/lib/food/water";
import { cn } from "@/lib/utils";
import { caption, cardSurface, choiceTile, errorText } from "./surfaces";

/** Glasses for the day: tap the next empty glass to add 250 ml, tap a full one to take the last back. */
export function WaterCard({ date, amounts, goalMl }: { date: string; amounts: number[]; goalMl: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [shown, change] = useOptimistic(amounts, (list: number[], action: "add" | "undo") => (action === "add" ? [...list, GLASS_ML] : list.slice(0, -1)));
  const [error, setError] = useState<string | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const day = waterDay(shown, goalMl);
  // One row of glasses for the goal; past the goal the last glass shows "+N".
  const slots = Math.min(Math.max(day.goalGlasses, day.glasses < day.goalGlasses ? day.goalGlasses : day.glasses + 1), 16);

  const run = (action: "add" | "undo") =>
    start(async () => {
      change(action);
      setError(null);
      const r = action === "add" ? await addWater({ date, ml: GLASS_ML }) : await undoWater({ date });
      if (!r.ok) setError(r.error);
      router.refresh();
    });

  return (
    <section aria-labelledby="water-h" className={cn(cardSurface, "grid gap-4 p-4")}>
      <div className="flex items-center gap-3">
        <IconTile tone="water">
          <Droplet />
        </IconTile>
        <div className="min-w-0 flex-1">
          <h2 id="water-h" className="text-base font-semibold">
            Water
          </h2>
          <p className={cn(caption, "tabular-nums")}>
            {formatWater(day.ml)} of {formatWater(day.goalMl)}
          </p>
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={() => setGoalOpen(true)} className="-mr-1.5 text-muted-foreground" aria-label="Change water goal">
          <Settings2 aria-hidden />
        </Button>
      </div>
      <ProgressBar decorative value={day.progress} tone="water" />
      <ol className="grid grid-cols-10 gap-1" aria-label={`${day.glasses} of ${day.goalGlasses} glasses`}>
        {Array.from({ length: slots }, (_, i) => {
          const full = i < day.glasses;
          const next = i === day.glasses;
          return (
            <li key={i} className="min-w-0">
              <button
                type="button"
                disabled={pending || (!full && !next)}
                onClick={() => run(full ? "undo" : "add")}
                aria-label={full ? `Glass ${i + 1}: drunk. Tap to take back the last glass` : next ? `Add glass ${i + 1} (${GLASS_ML} ml)` : `Glass ${i + 1}`}
                className={cn(
                  "grid aspect-[3/4] w-full place-items-center rounded-md border transition-colors duration-(--dur-fast)",
                  full ? "border-water bg-water/20" : next ? "border-dashed border-water hover:bg-water/10" : "border-border-strong/40",
                )}
              >
                {next && <Plus className="size-3.5 text-water" aria-hidden />}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="flex gap-3">
        <Button type="button" variant="ghost" onClick={() => run("undo")} disabled={pending || day.ml === 0}>
          <Minus aria-hidden /> Glass
        </Button>
        <Button type="button" variant="secondary" className="min-w-0 flex-1" onClick={() => run("add")} disabled={pending}>
          <Plus className="text-water" aria-hidden /> Add a glass ({GLASS_ML} ml)
        </Button>
      </div>
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
      <Sheet open={goalOpen} onClose={() => setGoalOpen(false)} title="Daily water goal">
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Water goal">
          {WATER_GOAL_CHOICES.map((ml) => (
            <button
              key={ml}
              type="button"
              aria-pressed={goalMl === ml}
              onClick={() =>
                start(async () => {
                  const r = await setWaterGoal({ ml });
                  if (!r.ok) return setError(r.error);
                  setGoalOpen(false);
                  router.refresh();
                })
              }
              className={cn("flex h-12 items-center justify-center gap-1.5 rounded-xl text-[15px] font-semibold tabular-nums", choiceTile(goalMl === ml))}
            >
              {formatWater(ml)}
              {goalMl === ml && <Check className="size-4 text-brand-text" aria-hidden />}
            </button>
          ))}
        </div>
      </Sheet>
    </section>
  );
}
