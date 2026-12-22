"use client";

import { Trash2, Utensils } from "lucide-react";
import { useState, useTransition } from "react";
import { deleteSavedMeal, logSavedMeal } from "@/app/(app)/food/actions";
import { caption, errorText, rowSurface } from "@/components/food/surfaces";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ListGroup } from "@/components/ui/list";
import type { Meal } from "@/lib/food/nutrition";
import type { SavedMealView } from "@/lib/food/queries";
import { cn } from "@/lib/utils";

/** One tap logs a whole saved meal into the chosen meal and day. */
export function SavedMealsTab({ meals, date, meal, onLogged }: { meals: SavedMealView[]; date: string; meal: Meal; onLogged: () => void }) {
  const [list, setList] = useState(meals);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (list.length === 0) {
    return (
      <EmptyState compact icon={Utensils}>
        <span className="block text-sm font-semibold text-foreground">Saved meals</span>
        No saved meals yet. On the Food page, open the ⋯ menu of a meal you&apos;ve logged and choose <span className="font-medium text-foreground">Save as a meal</span>.
      </EmptyState>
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
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
      <ListGroup>
        {list.map((m) => (
          <li key={m.id}>
            {confirming === m.id ? (
              <div className="grid gap-3 bg-danger-soft p-4">
                <p className="text-sm">Delete &quot;{m.name}&quot;? Food you already logged stays.</p>
                <div className="grid grid-cols-2 gap-3">
                  <Button type="button" variant="outline" onClick={() => setConfirming(null)}>
                    Keep
                  </Button>
                  <Button type="button" variant="destructive-solid" disabled={pending} onClick={() => remove(m.id)}>
                    Delete
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-center pr-2">
                <button type="button" onClick={() => log(m.id)} disabled={pending} className={cn(rowSurface, "w-auto min-w-0 flex-1 disabled:opacity-60")} aria-label={`Log ${m.name}`}>
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <span className="truncate text-[15px] leading-5 font-medium">{m.name}</span>
                    <span className={cn(caption, "tabular-nums")}>
                      {m.summary.count} {m.summary.count === 1 ? "item" : "items"} · {Math.round(m.summary.kcal)} kcal · P {Math.round(m.summary.protein)} g ·
                      C {Math.round(m.summary.carbs)} g · F {Math.round(m.summary.fat)} g
                    </span>
                    <span className={cn(caption, "truncate")}>{m.items.map((i) => i.name).join(", ")}</span>
                  </span>
                </button>
                <Button type="button" variant="ghost" size="icon" onClick={() => setConfirming(m.id)} className="text-muted-foreground" aria-label={`Delete ${m.name}`}>
                  <Trash2 aria-hidden />
                </Button>
              </div>
            )}
          </li>
        ))}
      </ListGroup>
    </div>
  );
}
