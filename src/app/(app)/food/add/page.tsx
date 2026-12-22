import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { dayLabel, resolveDayParam } from "@/lib/food/dates";
import { MEALS, type Meal } from "@/lib/food/nutrition";
import { BUILTIN_BY_SLUG } from "@/lib/food/builtinData";
import { getCustomFoods, getRecentAndFrequent, getRecipes, getSavedMeals } from "@/lib/food/queries";
import { resolveGapPick } from "@/lib/food/suggest";
import { gapPickSchema } from "@/lib/validation/food";
import { getUserToday } from "@/lib/time/server";
import { AddFood } from "./AddFood";

export const metadata: Metadata = { title: "Add food" };

export default function AddFoodPage({ searchParams }: PageProps<"/food/add">) {
  return (
    <Suspense fallback={<PageSkeleton hero={false} cards={4} />}>
      <AddFoodContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AddFoodContent({ searchParams }: { searchParams: PageProps<"/food/add">["searchParams"] }) {
  const { supabase } = await requireUser();
  const [params, today] = await Promise.all([searchParams, getUserToday()]);
  const date = resolveDayParam(params.date, today);
  const meal: Meal = (MEALS as readonly string[]).includes(params.meal as string) ? (params.meal as Meal) : "evening_snack";
  const [{ recent, frequent }, customFoods, savedMeals, recipes] = await Promise.all([getRecentAndFrequent(supabase), getCustomFoods(supabase), getSavedMeals(supabase), getRecipes(supabase)]);
  // Opened from a "Close the gap" idea: start on that food. Numbers are recomputed on the server when logged.
  const pick = gapPickSchema.safeParse({ pick: params.pick, unit: params.unit, qty: params.qty });
  const initialPick = resolveGapPick(pick.success ? pick.data : null, { builtins: BUILTIN_BY_SLUG, recent, frequent, customFoods });

  return (
    <div className="grid gap-4">
      <Link href={`/food?date=${date}`} className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> {dayLabel(date, today)}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Add food</h1>
      <AddFood
        date={date}
        initialMeal={meal}
        initialPick={initialPick}
        recent={recent}
        frequent={frequent}
        savedMeals={savedMeals}
        recipes={recipes}
        customFoods={customFoods.map((f) => ({
          ...f,
          grams_per_serving: f.grams_per_serving === null ? null : Number(f.grams_per_serving),
          kcal: Number(f.kcal),
          protein_g: Number(f.protein_g),
          carbs_g: Number(f.carbs_g),
          fat_g: Number(f.fat_g),
        }))}
      />
    </div>
  );
}
