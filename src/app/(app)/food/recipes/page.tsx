import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChefHat, ChevronRight, Plus } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { caption, rowSurface } from "@/components/food/surfaces";
import { PageHeader } from "@/components/layout/PageHeader";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-tile";
import { ListGroup } from "@/components/ui/list";
import { requireUser } from "@/lib/auth/session";
import { getRecipes } from "@/lib/food/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Recipes" };

export default function RecipesPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        title="Recipes"
        back={{ href: "/food", label: "Food" }}
        actions={
          <Link href="/food/recipes/new" className={buttonVariants({ variant: "tonal", size: "sm", className: "relative after:absolute after:-inset-1" })}>
            <Plus aria-hidden /> New recipe
          </Link>
        }
      />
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
      <EmptyState icon={ChefHat}>
        <span className="block font-medium text-foreground">No recipes yet</span>
        Add the ingredients once; the app works out calories and macros per serving.
      </EmptyState>
    );
  }
  return (
    <ListGroup>
      {recipes.map((r) => (
        <li key={r.id}>
          <Link href={`/food/recipes/${r.id}`} className={rowSurface}>
            <IconTile>
              <ChefHat />
            </IconTile>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] leading-5 font-medium">{r.name}</p>
              <p className={cn(caption, "tabular-nums")}>
                {Math.round(r.perServing.kcal)} kcal · P {Math.round(r.perServing.protein)} g · C {Math.round(r.perServing.carbs)} g · F {Math.round(r.perServing.fat)} g per serving ·{" "}
                {r.servings} servings
              </p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden />
          </Link>
        </li>
      ))}
    </ListGroup>
  );
}
