"use client";

import { Droplet, Minus, Plus, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { addWater, setWaterGoal, undoWater } from "@/app/(app)/food/actions";
import { Sheet } from "@/components/workout/Sheet";
import { formatWater, GLASS_ML, WATER_GOAL_CHOICES, waterDay } from "@/lib/food/water";
import { cn } from "@/lib/utils";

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
    <section aria-labelledby="water-h" className="grid gap-3 rounded-3xl border bg-card p-4">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400" aria-hidden>
          <Droplet className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="water-h" className="font-semibold">
            Water
          </h2>
          <p className="text-sm text-muted-foreground tabular-nums">
            {formatWater(day.ml)} of {formatWater(day.goalMl)}
          </p>
        </div>
        <button type="button" onClick={() => setGoalOpen(true)} className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted" aria-label="Change water goal">
          <Settings2 className="size-5" aria-hidden />
        </button>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className="h-full rounded-full bg-sky-500 transition-[width] duration-300" style={{ width: `${day.progress * 100}%` }} />
      </div>
      <ol className="flex flex-wrap gap-1" aria-label={`${day.glasses} of ${day.goalGlasses} glasses`}>
        {Array.from({ length: slots }, (_, i) => {
          const full = i < day.glasses;
          const next = i === day.glasses;
          return (
            <li key={i}>
              <button
                type="button"
                disabled={pending || (!full && !next)}
                onClick={() => run(full ? "undo" : "add")}
                aria-label={full ? `Glass ${i + 1}: drunk. Tap to take back the last glass` : next ? `Add glass ${i + 1} (${GLASS_ML} ml)` : `Glass ${i + 1}`}
                className={cn(
                  "relative flex h-10 w-[26px] flex-col justify-end overflow-hidden rounded-b-lg rounded-t-sm border-2 p-0.5 transition-colors",
                  full ? "border-sky-500 bg-sky-500/15" : next ? "border-dashed border-sky-500/60 hover:bg-sky-500/10" : "border-muted-foreground/20",
                )}
              >
                <span className={cn("block w-full rounded-b-md transition-[height] duration-300", full ? "h-full bg-sky-500" : "h-0")} />
                {next && <Plus className="absolute inset-0 m-auto size-3.5 text-sky-600 dark:text-sky-400" aria-hidden />}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => run("undo")}
          disabled={pending || day.ml === 0}
          className="flex h-10 items-center gap-1 rounded-xl bg-muted px-3 text-sm font-medium disabled:opacity-40"
        >
          <Minus className="size-4" aria-hidden /> Glass
        </button>
        <button type="button" onClick={() => run("add")} disabled={pending} className="flex h-10 flex-1 items-center justify-center gap-1 rounded-xl bg-sky-500 text-sm font-semibold text-white disabled:opacity-60">
          <Plus className="size-4" aria-hidden /> Add a glass ({GLASS_ML} ml)
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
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
              className={cn("h-12 rounded-xl border font-semibold tabular-nums", goalMl === ml ? "border-sky-500 bg-sky-500 text-white" : "hover:bg-muted")}
            >
              {formatWater(ml)}
            </button>
          ))}
        </div>
      </Sheet>
    </section>
  );
}
