import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChefHat, ChevronRight, Dumbbell, Moon, Plus, Sparkles } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { DateSwitcher } from "@/components/food/DateSwitcher";
import { EntryRow } from "@/components/food/EntryRow";
import { MacroBar } from "@/components/today/MacroBar";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { dayLabel, resolveDayParam } from "@/lib/food/dates";
import { addDays } from "@/lib/nutrition";
import { CopyDayCard } from "@/components/food/CopyDayCard";
import { MealMenu } from "@/components/food/MealMenu";
import {
  caloriesRemaining,
  groupByMeal,
  MEAL_LABELS,
  MEALS,
  sumMacros,
  targetForDate,
} from "@/lib/food/nutrition";
import { getLogsForDate } from "@/lib/food/queries";
import { getLatestPlan } from "@/lib/plans/queries";
import { getUserToday } from "@/lib/time/server";
import { getLiftingDays } from "@/lib/training/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Food" };

export default function FoodPage({ searchParams }: PageProps<"/food">) {
  return (
    <Suspense fallback={<PageSkeleton cards={4} />}>
      <FoodDay searchParams={searchParams} />
    </Suspense>
  );
}

async function FoodDay({
  searchParams,
}: {
  searchParams: PageProps<"/food">["searchParams"];
}) {
  const { supabase, userId } = await requireUser();
  const [params, today] = await Promise.all([searchParams, getUserToday()]);
  const date = resolveDayParam(params.date, today);

  const previousDate = addDays(date, -1);
  const [plan, logs, previousLogs] = await Promise.all([
    getLatestPlan(supabase, userId),
    getLogsForDate(supabase, date),
    getLogsForDate(supabase, previousDate),
  ]);
  const liftingDays = plan ? await getLiftingDays(supabase, plan.id) : null;
  const target = plan ? targetForDate(date, plan, liftingDays) : null;

  const totals = sumMacros(
    logs.map((l) => ({
      kcal: Number(l.calories),
      protein: Number(l.protein_g),
      carbs: Number(l.carbs_g),
      fat: Number(l.fat_g),
    })),
  );
  const byMeal = groupByMeal(logs);
  const previousByMeal = groupByMeal(previousLogs);
  const previousKcal = previousLogs.reduce((t, l) => t + Number(l.calories), 0);
  const remaining = target
    ? caloriesRemaining(target.calories, totals.kcal)
    : null;

  return (
    <div className="grid gap-5">
      <DateSwitcher date={date} today={today} />

      {target && remaining !== null ? (
        <Card>
          <CardContent className="grid gap-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-sm text-muted-foreground">
                  {remaining >= 0 ? "Calories remaining" : "Over target by"}
                </p>
                <p
                  className={cn(
                    "text-4xl font-semibold tabular-nums",
                    remaining < 0 && "text-destructive",
                  )}
                >
                  {Math.abs(remaining).toLocaleString("en-US")}
                </p>
              </div>
              <div className="text-right text-sm text-muted-foreground">
                {target.dayType && (
                  <p className="flex items-center justify-end gap-1 font-medium text-foreground">
                    {target.dayType === "training" ? (
                      <Dumbbell className="size-4" aria-hidden />
                    ) : (
                      <Moon className="size-4" aria-hidden />
                    )}
                    {target.dayType === "training"
                      ? "Training day"
                      : "Rest day"}
                  </p>
                )}
                <p className="tabular-nums">
                  {Math.round(totals.kcal).toLocaleString("en-US")} /{" "}
                  {target.calories.toLocaleString("en-US")} kcal
                </p>
              </div>
            </div>
            <div className="grid gap-3">
              <MacroBar
                label="Protein"
                value={Math.round(totals.protein)}
                target={target.proteinG}
                color="bg-sky-500"
              />
              <MacroBar
                label="Carbs"
                value={Math.round(totals.carbs)}
                target={target.carbG}
                color="bg-emerald-500"
              />
              <MacroBar
                label="Fat"
                value={Math.round(totals.fat)}
                target={target.fatG}
                color="bg-amber-500"
              />
            </div>
          </CardContent>
        </Card>
      ) : (
        <Link
          href="/onboarding"
          className="flex items-center justify-between rounded-xl border bg-card px-4 py-3 text-sm font-medium"
        >
          Set up your plan to see daily targets{" "}
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      )}

      <nav className="grid grid-cols-2 gap-2" aria-label="Food tools">
        <Link href="/food/plan" className="flex items-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm font-medium hover:bg-muted">
          <Sparkles className="size-4 text-muted-foreground" aria-hidden /> Plan my meals
        </Link>
        <Link href="/food/recipes" className="flex items-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm font-medium hover:bg-muted">
          <ChefHat className="size-4 text-muted-foreground" aria-hidden /> Recipes
        </Link>
      </nav>

      {logs.length === 0 && previousLogs.length > 0 && (
        <CopyDayCard
          fromDate={previousDate}
          toDate={date}
          label={dayLabel(previousDate, today)}
          count={previousLogs.length}
          kcal={previousKcal}
        />
      )}

      {MEALS.map((meal) => {
        const entries = byMeal[meal];
        const mealKcal = Math.round(
          entries.reduce((t, e) => t + Number(e.calories), 0),
        );
        return (
          <section
            key={meal}
            aria-labelledby={`meal-${meal}`}
            className="overflow-hidden rounded-xl border bg-card"
          >
            <div className="flex items-center justify-between gap-3 border-b px-4 py-2.5">
              <h2 id={`meal-${meal}`} className="font-semibold">
                {MEAL_LABELS[meal]}
                {entries.length > 0 && (
                  <span className="ml-2 text-sm font-normal tabular-nums text-muted-foreground">
                    {mealKcal} kcal
                  </span>
                )}
              </h2>
              <div className="flex items-center">
                <MealMenu
                  date={date}
                  today={today}
                  previousDate={previousDate}
                  meal={meal}
                  count={entries.length}
                  previousCount={previousByMeal[meal].length}
                />
                <Link
                  href={`/food/add?meal=${meal}&date=${date}`}
                  className="flex h-9 items-center gap-1 rounded-full px-3 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
                  aria-label={`Add food to ${MEAL_LABELS[meal]}`}
                >
                  <Plus className="size-4" aria-hidden /> Add
                </Link>
              </div>
            </div>
            {entries.length > 0 ? (
              <ul className="divide-y">
                {entries.map((e) => (
                  <EntryRow
                    key={e.id}
                    entry={{
                      ...e,
                      quantity: Number(e.quantity),
                      calories: Number(e.calories),
                      protein_g: Number(e.protein_g),
                      carbs_g: Number(e.carbs_g),
                      fat_g: Number(e.fat_g),
                    }}
                  />
                ))}
              </ul>
            ) : (
              <p className="px-4 py-3 text-sm text-muted-foreground">
                Nothing logged yet.
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
