"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { logRecipe } from "@/app/(app)/food/recipes/actions";
import { caption, errorText } from "@/components/food/surfaces";
import { sectionActionLink } from "@/components/layout/SectionHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ListGroup } from "@/components/ui/list";
import type { Meal } from "@/lib/food/nutrition";
import type { RecipeView } from "@/lib/food/queries";
import { cn } from "@/lib/utils";

/** Recipes in Add food → Meals: pick servings and log with one tap. */
export function RecipesSection({ recipes, date, meal, onLogged }: { recipes: RecipeView[]; date: string; meal: Meal; onLogged: () => void }) {
  const [servings, setServings] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <section className="grid gap-2" aria-labelledby="recipes-h">
      <div className="flex items-center justify-between gap-3">
        <h3 id="recipes-h" className="text-base font-semibold">
          Recipes
        </h3>
        <Link href="/food/recipes" className={sectionActionLink}>
          Manage
        </Link>
      </div>
      {recipes.length === 0 && (
        <p className="text-sm text-muted-foreground">
          <Link href="/food/recipes/new" className="font-medium text-brand-text underline underline-offset-4">
            Add a recipe
          </Link>{" "}
          and the app works out the nutrition per serving.
        </p>
      )}
      {recipes.length > 0 && (
        <ListGroup>
          {recipes.map((r) => {
            const s = servings[r.id] ?? "1";
            const n = Number(s);
            return (
              <li key={r.id} className="flex min-h-14 items-center gap-2 py-2 pr-3 pl-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] leading-5 font-medium">{r.name}</p>
                  <p className={cn(caption, "tabular-nums")}>
                    {Math.round(r.perServing.kcal * (n > 0 ? n : 1))} kcal · P {Math.round(r.perServing.protein * (n > 0 ? n : 1))} g
                  </p>
                </div>
                <label className={cn(caption, "flex shrink-0 items-center gap-1")}>
                  <Input
                    type="number"
                    inputMode="decimal"
                    min="0.25"
                    step="0.25"
                    value={s}
                    onChange={(e) => setServings((m) => ({ ...m, [r.id]: e.target.value }))}
                    aria-label={`Servings of ${r.name}`}
                    className="h-11 w-16 px-2 text-center tabular-nums"
                  />
                  srv
                </label>
                <Button
                  type="button"
                  variant="tonal"
                  disabled={pending || !(n > 0)}
                  onClick={() =>
                    start(async () => {
                      setError(null);
                      const res = await logRecipe({ id: r.id, date, meal, servings: n });
                      if (res.ok) onLogged();
                      else setError(res.error);
                    })
                  }
                  aria-label={`Log ${r.name}`}
                >
                  Log
                </Button>
              </li>
            );
          })}
        </ListGroup>
      )}
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
    </section>
  );
}
