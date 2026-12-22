import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { customFoodNumbers } from "@/lib/food/custom";
import { getCustomFoods, getRecentFoods, getRecipes } from "@/lib/food/queries";
import { RecipeEditor } from "../RecipeEditor";

export const metadata: Metadata = { title: "Recipe" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function RecipePage({ params }: PageProps<"/food/recipes/[id]">) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Link
        href="/food/recipes"
        className="-mb-3 -ml-2 inline-flex h-11 w-fit items-center gap-1 rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors duration-(--dur-fast) hover:text-foreground"
      >
        <ChevronLeft className="size-4" aria-hidden /> Recipes
      </Link>
      <Suspense fallback={<PageSkeleton hero={false} cards={2} />}>
        <Editor params={params} />
      </Suspense>
    </div>
  );
}

async function Editor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireUser();
  const [[recipe], recent, custom] = await Promise.all([getRecipes(supabase, id), getRecentFoods(supabase), getCustomFoods(supabase)]);
  if (!recipe) notFound();
  return (
    <>
      <h1 className="type-title">{recipe.name}</h1>
      <RecipeEditor recipe={recipe} recent={recent} customFoods={custom.map(customFoodNumbers)} />
    </>
  );
}
