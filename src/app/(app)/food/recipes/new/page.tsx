import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireUser } from "@/lib/auth/session";
import { customFoodNumbers } from "@/lib/food/custom";
import { getCustomFoods, getRecentFoods } from "@/lib/food/queries";
import { RecipeEditor } from "../RecipeEditor";

export const metadata: Metadata = { title: "New recipe" };

export default function NewRecipePage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader title="New recipe" back={{ href: "/food/recipes", label: "Recipes" }} />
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
