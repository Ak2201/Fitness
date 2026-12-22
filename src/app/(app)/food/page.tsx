import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChefHat, ChevronRight, Sparkles } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { CopyDayCard } from "@/components/food/CopyDayCard";
import { DayRings } from "@/components/food/DayRings";
import { FastingCard } from "@/components/food/FastingCard";
import { GapIdeas } from "@/components/food/GapIdeas";
import { MealCard } from "@/components/food/MealCard";
import { MealMenu } from "@/components/food/MealMenu";
import { WaterCard } from "@/components/food/WaterCard";
import { WeekStrip } from "@/components/food/WeekStrip";
import { activityBurned } from "@/lib/activity/balance";
import { getBalanceInputs, getLatestWeightKg } from "@/lib/activity/queries";
import { requireUser } from "@/lib/auth/session";
import { DISCLAIMER } from "@/lib/config";
import { dayLabel, resolveDayParam, weekStrip } from "@/lib/food/dates";
import { groupByMeal, mealBudgets, MEALS, sumMacros, targetForDate } from "@/lib/food/nutrition";
import { getLogsForDate } from "@/lib/food/queries";
import { DEFAULT_WATER_GOAL_ML } from "@/lib/food/water";
import { addDays } from "@/lib/nutrition";
import { getLatestPlan } from "@/lib/plans/queries";
import { getUserToday } from "@/lib/time/server";
import { isoWeekdayOf } from "@/lib/training/queue";
import { getLiftingDays } from "@/lib/training/queries";

export const metadata: Metadata = { title: "Food" };

export default function FoodPage({ searchParams }: PageProps<"/food">) {
  return (
    <Suspense fallback={<PageSkeleton cards={4} />}>
      <FoodDay searchParams={searchParams} />
    </Suspense>
  );
}

async function FoodDay({ searchParams }: { searchParams: PageProps<"/food">["searchParams"] }) {
  const { supabase, userId } = await requireUser();
  const [params, today] = await Promise.all([searchParams, getUserToday()]);
  const date = resolveDayParam(params.date, today);
  const previousDate = addDays(date, -1);
  const monday = addDays(date, 1 - isoWeekdayOf(date));

  const [plan, logs, previousLogs, week, water, profile, [inputs], weightKg] = await Promise.all([
    getLatestPlan(supabase, userId),
    getLogsForDate(supabase, date),
    getLogsForDate(supabase, previousDate),
    supabase.from("food_logs").select("logged_on").gte("logged_on", monday).lte("logged_on", addDays(monday, 6)),
    supabase.from("water_logs").select("ml").eq("logged_on", date).order("created_at"),
    supabase.from("profiles").select("water_goal_ml").eq("id", userId).maybeSingle(),
    getBalanceInputs(supabase, [date]),
    getLatestWeightKg(supabase),
  ]);
  const liftingDays = plan ? await getLiftingDays(supabase, plan.id) : null;
  const target = plan ? targetForDate(date, plan, liftingDays) : null;
  const budgets = target ? mealBudgets(target.calories) : null;

  const totals = sumMacros(logs.map((l) => ({ kcal: Number(l.calories), protein: Number(l.protein_g), carbs: Number(l.carbs_g), fat: Number(l.fat_g) })));
  const byMeal = groupByMeal(logs);
  const previousByMeal = groupByMeal(previousLogs);
  const previousKcal = previousLogs.reduce((t, l) => t + Number(l.calories), 0);
  const days = weekStrip(date, today, new Set((week.data ?? []).map((r) => r.logged_on)));
  const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

  return (
    <div className="grid gap-4">
      <WeekStrip days={days} date={date} today={today} />

      {target ? (
        <DayRings
          eaten={totals.kcal}
          burned={inputs ? activityBurned(inputs, weightKg) : 0}
          target={target.calories}
          dayType={target.dayType ?? null}
          macros={[
            { label: "Protein", value: totals.protein, target: target.proteinG, color: "var(--viz-series-1)" },
            { label: "Carbs", value: totals.carbs, target: target.carbG, color: "var(--viz-series-3)" },
            { label: "Fat", value: totals.fat, target: target.fatG, color: "var(--viz-series-2)" },
          ]}
        />
      ) : (
        <Link href="/onboarding" className="flex items-center justify-between rounded-2xl border bg-card px-4 py-3 text-sm font-medium">
          Set up your plan to see daily targets <ChevronRight className="size-4" aria-hidden />
        </Link>
      )}
      {target && <GapIdeas date={date} today={today} kcalLeft={target.calories - totals.kcal} proteinLeft={target.proteinG - totals.protein} budgets={budgets} />}

      {logs.length === 0 && previousLogs.length > 0 && (
        <CopyDayCard fromDate={previousDate} toDate={date} label={dayLabel(previousDate, today)} count={previousLogs.length} kcal={previousKcal} />
      )}

      {MEALS.map((meal) => (
        <MealCard
          key={meal}
          meal={meal}
          date={date}
          budget={budgets ? budgets[meal] : null}
          entries={byMeal[meal].map((e) => ({
            ...e,
            quantity: Number(e.quantity),
            calories: Number(e.calories),
            protein_g: Number(e.protein_g),
            carbs_g: Number(e.carbs_g),
            fat_g: Number(e.fat_g),
            unit_fiber_g: n(e.unit_fiber_g),
            unit_sugar_g: n(e.unit_sugar_g),
            unit_sodium_mg: n(e.unit_sodium_mg),
          }))}
          menu={<MealMenu date={date} today={today} previousDate={previousDate} meal={meal} count={byMeal[meal].length} previousCount={previousByMeal[meal].length} />}
        />
      ))}

      <WaterCard date={date} amounts={(water.data ?? []).map((w) => w.ml)} goalMl={profile.data?.water_goal_ml ?? DEFAULT_WATER_GOAL_ML} />
      <FastingCard />

      <nav className="grid grid-cols-2 gap-2" aria-label="Food tools">
        <Link href="/food/plan" className="flex items-center gap-2 rounded-2xl border bg-card px-4 py-3 text-sm font-medium hover:bg-muted">
          <Sparkles className="size-4 text-brand-text" aria-hidden /> Plan my meals
        </Link>
        <Link href="/food/recipes" className="flex items-center gap-2 rounded-2xl border bg-card px-4 py-3 text-sm font-medium hover:bg-muted">
          <ChefHat className="size-4 text-brand-text" aria-hidden /> Recipes
        </Link>
      </nav>
      {target && <p className="text-center text-xs text-muted-foreground">Meal budgets are a suggested split of your daily target. {DISCLAIMER}</p>}
    </div>
  );
}
