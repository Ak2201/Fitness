"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { logRecipe } from "@/app/(app)/food/recipes/actions";
import type { Meal } from "@/lib/food/nutrition";
import type { RecipeView } from "@/lib/food/queries";

/** Recipes in Add food → Meals: pick servings and log with one tap. */
export function RecipesSection({ recipes, date, meal, onLogged }: { recipes: RecipeView[]; date: string; meal: Meal; onLogged: () => void }) {
  const [servings, setServings] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <section className="grid gap-2" aria-labelledby="recipes-h">
      <div className="flex items-center justify-between">
        <h3 id="recipes-h" className="text-sm font-semibold">
          Recipes
        </h3>
        <Link href="/food/recipes" className="text-sm text-primary">
          Manage
        </Link>
      </div>
      {recipes.length === 0 && (
        <p className="text-sm text-muted-foreground">
          <Link href="/food/recipes/new" className="underline">
            Add a recipe
          </Link>{" "}
          and the app works out the nutrition per serving.
        </p>
      )}
      <ul className="grid gap-2">
        {recipes.map((r) => {
          const s = servings[r.id] ?? "1";
          const n = Number(s);
          return (
            <li key={r.id} className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{r.name}</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {Math.round(r.perServing.kcal * (n > 0 ? n : 1))} kcal · P {Math.round(r.perServing.protein * (n > 0 ? n : 1))} g
                </p>
              </div>
              <label className="flex items-center gap-1 text-xs text-muted-foreground">
                <input
                  type="number"
                  inputMode="decimal"
                  min="0.25"
                  step="0.25"
                  value={s}
                  onChange={(e) => setServings((m) => ({ ...m, [r.id]: e.target.value }))}
                  aria-label={`Servings of ${r.name}`}
                  className="h-9 w-16 rounded-lg border border-input bg-background px-2 text-base text-foreground"
                />
                srv
              </label>
              <button
                type="button"
                disabled={pending || !(n > 0)}
                onClick={() =>
                  start(async () => {
                    setError(null);
                    const res = await logRecipe({ id: r.id, date, meal, servings: n });
                    if (res.ok) onLogged();
                    else setError(res.error);
                  })
                }
                className="h-9 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground"
                aria-label={`Log ${r.name}`}
              >
                Log
              </button>
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
