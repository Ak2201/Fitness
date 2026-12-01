import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { customFoodNumbers } from "@/lib/food/custom";
import { getCustomFoods, getRecentFoods } from "@/lib/food/queries";
import { RecipeEditor } from "../RecipeEditor";

export const metadata: Metadata = { title: "New recipe" };

export default function NewRecipePage() {
  return (
    <div className="grid gap-5">
      <Link href="/food/recipes" className="-mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> Recipes
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">New recipe</h1>
      <Suspense fallback={<PageSkeleton hero={false} cards={2} />}>
        <Editor />
      </Suspense>
    </div>
  );
}

async function Editor() {
  const { supabase } = await requireUser();
  const [recent, custom] = await Promise.all([getRecentFoods(supabase), getCustomFoods(supabase)]);
  return <RecipeEditor recent={recent} customFoods={custom.map(customFoodNumbers)} />;
}
