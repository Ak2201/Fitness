import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, CalendarCheck, ChevronRight, CircleAlert, ClipboardList, Scale, Utensils } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { ListGroup, ListRow } from "@/components/ui/list";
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
    <Suspense fallback={<PageSkeleton />}>
      <TodayContent />
    </Suspense>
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
    // pb-14 on phones: room to scroll the last row clear of the round "+" (quick log) in the bottom-right corner.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 pb-14 md:pb-0">
      <PageHeader overline={<TodayDate />} title={profile?.display_name ? `Hi, ${profile.display_name}` : "Today"} wrap />
      <InstallTip />

      <TodayOverview
        base={{ calories: plan.calorie_target, proteinG: plan.protein_g, fatG: plan.fat_g, carbG: plan.carb_g }}
        dayTypes={dayTypes}
        week={week}
        eaten={{ kcal: Math.round(eaten.kcal), protein: Math.round(eaten.protein), carbs: Math.round(eaten.carbs), fat: Math.round(eaten.fat) }}
      />

      <Suspense fallback={null}><DailyScoreSection /></Suspense>
      <AdjustmentCard actionableOnly unit={units.weight} />
      {goal && <GoalDateCard view={goal} unit={units.weight} />}

      {plan.safety_flags.length > 0 && (
        <Link
          href={`/plan/${plan.id}`}
          className="flex min-h-12 items-center gap-2.5 rounded-xl bg-warning-soft p-3.5 text-sm transition-transform duration-(--dur-fast) active:scale-[0.98]"
        >
          <CircleAlert className="size-[18px] shrink-0 text-warning-text" aria-hidden />
          <span className="min-w-0 flex-1">
            Your plan has {plan.safety_flags.length === 1 ? "a warning" : `${plan.safety_flags.length} warnings`} to review.
          </span>
          <ChevronRight className="size-4 shrink-0" aria-hidden />
        </Link>
      )}

      <ListGroup>
        <ListRow
          href="/food"
          icon={<Utensils />}
          title={todayLogs.length ? "Today's food" : "Log your first meal"}
          subtitle={<span className="tabular-nums">{mealKcal.map((m) => `${MEAL_LABELS[m.meal]} ${m.kcal}`).join(" · ")}</span>}
        />
        <ListRow
          href="/progress"
          icon={<Scale />}
          title="Weight"
          subtitle={<span className="font-medium text-brand-text">+ Weight</span>}
          trailing={
            // Weights sit at the trailing edge on two lines, so the row still fits a 360 px screen in lb.
            <span className="grid shrink-0 justify-items-end gap-0.5 text-right tabular-nums">
              <span className="text-sm font-medium">
                {weight ? formatBodyWeight(Number(weight.weight_kg), units.weight) : "—"}
                {plan.target_weight_kg !== null && plan.goal !== "maintain" && (
                  <span className="font-normal text-muted-foreground"> → {formatBodyWeight(Number(plan.target_weight_kg), units.weight)}</span>
                )}
              </span>
              {weekAvg && <span className="text-[13px] leading-[18px] text-muted-foreground">7-day avg {formatBodyWeight(weekAvg.avgKg, units.weight)}</span>}
            </span>
          }
        />
        <ListRow
          href="/activity"
          icon={<Activity />}
          // The shared row cuts long lines short; these two carry numbers, so they wrap as they did before.
          title={
            <span className="block whitespace-normal">
              Activity {activityKcal > 0 ? <span className="tabular-nums">· {activityKcal} kcal</span> : <span className="font-normal text-muted-foreground">· add cardio or import Apple Health</span>}
            </span>
          }
          subtitle={
            <span className="block whitespace-normal tabular-nums">
              Burned ≈ {todayBalance.burned.toLocaleString("en-US")} kcal{todayBalance.basis === "estimate" ? " (estimate)" : ""}
              {todayBalance.balance !== null && ` · balance ${todayBalance.balance > 0 ? "+" : todayBalance.balance < 0 ? "−" : ""}${Math.abs(todayBalance.balance)} so far`}
            </span>
          }
        />
        <ListRow href="/progress/week" icon={<CalendarCheck />} title="Your week so far" />
        <ListRow href={`/plan/${plan.id}`} icon={<ClipboardList />} title="Your plan" value={`v${plan.version} · ${plan.training_days} days/week`} />
      </ListGroup>
    </div>
  );
}
