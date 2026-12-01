import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChefHat, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { getRecipes } from "@/lib/food/queries";

export const metadata: Metadata = { title: "Recipes" };

export default function RecipesPage() {
  return (
    <div className="grid gap-5">
      <Link href="/food" className="-mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> Food
      </Link>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Recipes</h1>
        <Link href="/food/recipes/new" className="flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground">
          <Plus className="size-4" aria-hidden /> New recipe
        </Link>
      </div>
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <RecipeList />
      </Suspense>
    </div>
  );
}

async function RecipeList() {
  const { supabase } = await requireUser();
  const recipes = await getRecipes(supabase);
  if (recipes.length === 0) {
    return (
      <div className="grid place-items-center gap-2 rounded-2xl border border-dashed p-8 text-center">
        <ChefHat className="size-8 text-muted-foreground" aria-hidden />
        <p className="font-medium">No recipes yet</p>
        <p className="text-sm text-muted-foreground">Add the ingredients once; the app works out calories and macros per serving.</p>
      </div>
    );
  }
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
      {recipes.map((r) => (
        <li key={r.id}>
          <Link href={`/food/recipes/${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{r.name}</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {Math.round(r.perServing.kcal)} kcal · P {Math.round(r.perServing.protein)} g · C {Math.round(r.perServing.carbs)} g · F {Math.round(r.perServing.fat)} g per serving ·{" "}
                {r.servings} servings
              </p>
            </div>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
