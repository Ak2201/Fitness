import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, ChevronRight, CircleAlert, Scale, Utensils } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { InstallTip } from "@/components/pwa/InstallTip";
import { TodayOverview } from "@/components/today/TodayOverview";
import { TodayDate } from "@/components/today/TodayDate";
import { requireUser } from "@/lib/auth/session";
import { formatBodyWeight } from "@/lib/units";
import { getUnits } from "@/lib/units/queries";
import { getLogsForDate } from "@/lib/food/queries";
import { MEAL_LABELS, MEALS, sumMacros } from "@/lib/food/nutrition";
import { getLatestPlan, getLatestWeight, getProfile } from "@/lib/plans/queries";
import { rollingAverage } from "@/lib/progress/weight";
import { GoalDateCard } from "@/components/progress/GoalDateCard";
import { DailyScoreSection } from "@/components/progress/DailyScoreSection";
import { dayBalance } from "@/lib/activity/balance";
import { getGoalView } from "@/lib/progress/goalProjection.server";
import { getBalanceInputs } from "@/lib/activity/queries";
import { getUserToday } from "@/lib/time/server";
import { AdjustmentCard } from "@/components/ai/AdjustmentCard";
import { sessionMinutes, toWeekDays } from "@/lib/training";
import { getProgramForPlan } from "@/lib/training/queries";

export const metadata: Metadata = { title: "Today" };

export default function TodayPage() {
  return (
    <div className="grid gap-5">
      <InstallTip />
      <Suspense fallback={<PageSkeleton />}>
        <TodayContent />
      </Suspense>
    </div>
  );
}

async function TodayContent() {
  const { supabase, userId } = await requireUser();
  const [plan, profile, weight] = await Promise.all([
    getLatestPlan(supabase, userId),
    getProfile(supabase, userId),
    getLatestWeight(supabase, userId),
  ]);
  if (!plan) redirect("/onboarding");
  const loaded = await getProgramForPlan(supabase, plan.id);
  const week = loaded
    ? toWeekDays(
        loaded.sessions.map((s) => ({ ...s, exerciseCount: s.exercises.length, minutes: sessionMinutes(s.exercises) })),
        loaded.program.cardio_plan,
      )
    : null;
  const dayTypes =
    plan.training_day_calories !== null &&
    plan.rest_day_calories !== null &&
    plan.training_day_carb_g !== null &&
    plan.rest_day_carb_g !== null
      ? {
          training: { calories: plan.training_day_calories, carbG: plan.training_day_carb_g },
          rest: { calories: plan.rest_day_calories, carbG: plan.rest_day_carb_g },
        }
      : null;

  const [todayLogs, { data: recentWeights }, units] = await Promise.all([
    getLogsForDate(supabase, await getUserToday()),
    supabase.from("body_metrics").select("measured_on, weight_kg").order("measured_on", { ascending: false }).limit(14),
    getUnits(supabase, userId),
  ]);
  const todayIso = await getUserToday();
  const goal = await getGoalView(supabase, plan, todayIso);
  const latestKg = weight ? Number(weight.weight_kg) : Number(plan.start_weight_kg);
  const [todayInputs] = await getBalanceInputs(supabase, [todayIso]);
  const todayBalance = dayBalance(todayInputs, { bmr: plan.bmr, tdee: plan.tdee, calorieTarget: plan.calorie_target, weightKg: latestKg });
  const activityKcal = Math.round(
    (todayInputs.appleActiveKcal ?? 0) + todayInputs.manualKcal + (todayInputs.appleActiveKcal === null ? todayInputs.importedWorkoutKcal : 0),
  );
  const weekAvg = rollingAverage((recentWeights ?? []).map((w) => ({ date: w.measured_on, weightKg: Number(w.weight_kg) }))).at(-1);
  const eaten = sumMacros(
    todayLogs.map((l) => ({ kcal: Number(l.calories), protein: Number(l.protein_g), carbs: Number(l.carbs_g), fat: Number(l.fat_g) })),
  );
  const mealKcal = MEALS.map((m) => ({
    meal: m,
    kcal: Math.round(todayLogs.filter((l) => l.meal === m).reduce((t, l) => t + Number(l.calories), 0)),
  }));

  return (
    // minmax(0,1fr): long one-line summaries truncate instead of widening the page past the phone screen.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <header>
        <p className="text-sm text-muted-foreground">
          <TodayDate />
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">
          {profile?.display_name ? `Hi, ${profile.display_name}` : "Today"}
        </h1>
      </header>

      <Suspense fallback={null}><DailyScoreSection /></Suspense>
      <AdjustmentCard actionableOnly unit={units.weight} />
      {goal && <GoalDateCard view={goal} unit={units.weight} />}
      <Link href="/progress/week" className="flex items-center justify-between rounded-xl border bg-card px-4 py-3 text-sm font-medium hover:bg-muted">
        Your week so far <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
      </Link>

      <TodayOverview
        base={{ calories: plan.calorie_target, proteinG: plan.protein_g, fatG: plan.fat_g, carbG: plan.carb_g }}
        dayTypes={dayTypes}
        week={week}
        eaten={{ kcal: Math.round(eaten.kcal), protein: Math.round(eaten.protein), carbs: Math.round(eaten.carbs), fat: Math.round(eaten.fat) }}
      />

      <Link href="/food" className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 transition-colors hover:bg-muted/50">
        <Utensils className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-medium">{todayLogs.length ? "Today's food" : "Log your first meal"}</p>
          <p className="truncate text-muted-foreground tabular-nums">
            {mealKcal.map((m) => `${MEAL_LABELS[m.meal]} ${m.kcal}`).join(" · ")}
          </p>
        </div>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
      </Link>

      {plan.safety_flags.length > 0 && (
        <Link
          href={`/plan/${plan.id}`}
          className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/5 px-4 py-3 text-sm"
        >
          <CircleAlert className="size-4 shrink-0 text-amber-600" aria-hidden />
          Your plan has {plan.safety_flags.length === 1 ? "a warning" : `${plan.safety_flags.length} warnings`} to review.
          <ChevronRight className="ml-auto size-4" aria-hidden />
        </Link>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Link href={`/plan/${plan.id}`} className="rounded-xl border bg-card px-4 py-3 transition-colors hover:bg-muted/50">
          <p className="text-sm text-muted-foreground">Your plan</p>
          <p className="mt-0.5 flex items-center justify-between font-medium">
            v{plan.version} · {plan.training_days} days/week
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
          </p>
        </Link>
        <Link href="/progress" className="rounded-xl border bg-card px-4 py-3 transition-colors hover:bg-muted/50">
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Scale className="size-4" aria-hidden /> Weight
            <span className="ml-auto text-xs font-medium text-primary">+ Weight</span>
          </p>
          <p className="mt-0.5 font-medium tabular-nums">
            {weight ? formatBodyWeight(Number(weight.weight_kg), units.weight) : "—"}
            {plan.target_weight_kg !== null && plan.goal !== "maintain" && (
              <span className="font-normal text-muted-foreground"> → {formatBodyWeight(Number(plan.target_weight_kg), units.weight)}</span>
            )}
          </p>
          {weekAvg && <p className="text-xs text-muted-foreground tabular-nums">7-day avg {formatBodyWeight(weekAvg.avgKg, units.weight)}</p>}
        </Link>
      </div>
      <Link href="/activity" className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 transition-colors hover:bg-muted/50">
        <Activity className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-medium">
            Activity {activityKcal > 0 ? <span className="tabular-nums">· {activityKcal} kcal</span> : <span className="font-normal text-muted-foreground">· add cardio or import Apple Health</span>}
          </p>
          <p className="text-muted-foreground tabular-nums">
            Burned ≈ {todayBalance.burned.toLocaleString("en-US")} kcal{todayBalance.basis === "estimate" ? " (estimate)" : ""}
            {todayBalance.balance !== null && ` · balance ${todayBalance.balance > 0 ? "+" : todayBalance.balance < 0 ? "−" : ""}${Math.abs(todayBalance.balance)} so far`}
          </p>
        </div>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
      </Link>
    </div>
  );
}
