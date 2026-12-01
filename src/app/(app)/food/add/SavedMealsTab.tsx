"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { deleteSavedMeal, logSavedMeal } from "@/app/(app)/food/actions";
import type { Meal } from "@/lib/food/nutrition";
import type { SavedMealView } from "@/lib/food/queries";

/** One tap logs a whole saved meal into the chosen meal and day. */
export function SavedMealsTab({ meals, date, meal, onLogged }: { meals: SavedMealView[]; date: string; meal: Meal; onLogged: () => void }) {
  const [list, setList] = useState(meals);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (list.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        <span className="block text-sm font-semibold text-foreground">Saved meals</span>
        No saved meals yet. On the Food page, open the ⋯ menu of a meal you&apos;ve logged and choose <span className="font-medium text-foreground">Save as a meal</span>.
      </p>
    );
  }

  const log = (id: string) =>
    start(async () => {
      setError(null);
      const r = await logSavedMeal({ id, date, meal });
      if (r.ok) onLogged();
      else setError(r.error);
    });
  const remove = (id: string) =>
    start(async () => {
      setError(null);
      const r = await deleteSavedMeal({ id });
      if (r.ok) setList((l) => l.filter((m) => m.id !== id));
      else setError(r.error);
      setConfirming(null);
    });

  return (
    <div className="grid gap-2">
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <ul className="grid gap-2">
        {list.map((m) => (
          <li key={m.id} className="rounded-xl border bg-card">
            {confirming === m.id ? (
              <div className="flex items-center gap-2 p-3 text-sm">
                <span className="flex-1">Delete &quot;{m.name}&quot;? Food you already logged stays.</span>
                <button type="button" className="h-9 rounded-lg border px-3" onClick={() => setConfirming(null)}>
                  Keep
                </button>
                <button type="button" className="h-9 rounded-lg bg-destructive px-3 text-white" disabled={pending} onClick={() => remove(m.id)}>
                  Delete
                </button>
              </div>
            ) : (
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => log(m.id)}
                  disabled={pending}
                  className="grid flex-1 gap-0.5 px-4 py-3 text-left active:scale-[0.99]"
                  aria-label={`Log ${m.name}`}
                >
                  <span className="font-medium">{m.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {m.summary.count} {m.summary.count === 1 ? "item" : "items"} · {Math.round(m.summary.kcal)} kcal · P {Math.round(m.summary.protein)} g ·
                    C {Math.round(m.summary.carbs)} g · F {Math.round(m.summary.fat)} g
                  </span>
                  <span className="truncate text-xs text-muted-foreground">{m.items.map((i) => i.name).join(", ")}</span>
                </button>
                <button type="button" onClick={() => setConfirming(m.id)} className="grid size-11 place-items-center text-muted-foreground" aria-label={`Delete ${m.name}`}>
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
