import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarCheck, ChartColumn, Flame, Ruler, Scale } from "lucide-react";
import { AdjustmentCard } from "@/components/ai/AdjustmentCard";
import { BalanceChart } from "@/components/progress/BalanceChart";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { HubTile } from "@/components/progress/HubTile";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StrengthChart } from "@/components/progress/StrengthChart";
import { WeighInForm, WeighInList } from "@/components/progress/WeighInForm";
import { WeightChart } from "@/components/progress/WeightChart";
import { GoalDateCard } from "@/components/progress/GoalDateCard";
import { AchievementsLink } from "@/components/progress/AchievementsLink";
import { getGoalView } from "@/lib/progress/goalProjection.server";
import { requireUser } from "@/lib/auth/session";
import { averageBalance, dayBalance, lastNDays, plannedBalance } from "@/lib/activity/balance";
import { getBalanceInputs } from "@/lib/activity/queries";
import { getLatestPlan } from "@/lib/plans/queries";
import { linearTrend, rollingAverage } from "@/lib/progress/weight";
import { getUserToday } from "@/lib/time/server";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import { getStrengthHistory } from "@/lib/workouts/queries";
import { bodyWeightDelta, formatBodyWeight, kgToUnit, type WeightUnit } from "@/lib/units";
import { getUnits } from "@/lib/units/queries";

export const metadata: Metadata = { title: "Progress" };

export default function ProgressPage() {
  return (
    // Bottom padding on a phone: the quick-log "+" floats bottom-right, so the last row can scroll clear of it.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 pb-14 md:pb-0">
      <PageHeader title="Progress" />
      <Suspense fallback={<PageSkeleton cards={3} />}>
        <ProgressContent />
      </Suspense>
    </div>
  );
}

function trendText(kgPerWeek: number, unit: WeightUnit): string {
  if (Math.abs(kgPerWeek) < 0.05) return "holding steady";
  return `${kgPerWeek > 0 ? "+" : "−"}${bodyWeightDelta(Math.abs(kgPerWeek), unit)} ${unit}/week`;
}

async function ProgressContent() {
  const { supabase, userId } = await requireUser();
  const [today, plan, { data: metrics }, strength, units] = await Promise.all([
    getUserToday(),
    getLatestPlan(supabase, userId),
    supabase.from("body_metrics").select("id, measured_on, weight_kg, body_fat_pct").order("measured_on", { ascending: false }).limit(730),
    getStrengthHistory(supabase),
    getUnits(supabase, userId),
  ]);

  const rows = (metrics ?? []).map((m) => ({
    id: m.id,
    date: m.measured_on,
    weightKg: Number(m.weight_kg),
    bodyFatPct: m.body_fat_pct === null ? null : Number(m.body_fat_pct),
  }));
  const weighIns = rows.map((r) => ({ date: r.date, weightKg: r.weightKg }));
  const avg = rollingAverage(weighIns).at(-1);
  const trend = linearTrend(weighIns, today);
  const target = plan && plan.goal !== "maintain" && plan.target_weight_kg !== null ? Number(plan.target_weight_kg) : null;

  const latestKg = rows[0]?.weightKg ?? (plan ? Number(plan.start_weight_kg) : null);
  const energyPlan = plan && latestKg ? { bmr: plan.bmr, tdee: plan.tdee, calorieTarget: plan.calorie_target, weightKg: latestKg } : null;
  const balanceDays = energyPlan
    ? (await getBalanceInputs(supabase, lastNDays(today, 14))).map((d) => dayBalance(d, energyPlan))
    : [];
  const avgBalance = averageBalance(balanceDays);

  const strengthSeries = [...strength]
    .map(([slug, points]) => ({
      slug,
      name: EXERCISES_BY_SLUG.get(slug)?.name ?? slug,
      points: points.map((p) => ({ date: p.date, e1rm: Math.round(kgToUnit(p.e1rm, units.weight) * 10) / 10 })),
    }))
    .sort((a, b) => b.points.length - a.points.length || a.name.localeCompare(b.name));

  const goal = plan ? await getGoalView(supabase, plan, today) : null;

  return (
    <>
      {goal && <GoalDateCard view={goal} showHistory unit={units.weight} />}
      <nav className="grid grid-cols-2 gap-3" aria-label="More progress">
        <HubTile href="/progress/week" icon={<CalendarCheck />} title="Weekly check-in" />
        <HubTile href="/progress/body" icon={<Ruler />} title={<>Measurements &amp; photos</>} />
        <AchievementsLink />
        <HubTile href="/workout/stats" icon={<ChartColumn />} title="Workout statistics" />
      </nav>
      <AdjustmentCard unit={units.weight} />

      <section className="grid gap-3" aria-labelledby="weight-h">
        <SectionHeader id="weight-h" icon={Scale} title="Body weight" />
        <Card>
          <CardContent className="grid gap-4">
            {avg && (
              <div className="flex items-end justify-between gap-3">
                <p className="grid min-w-0 gap-1">
                  <span className="text-[13px] leading-[18px] text-muted-foreground">7-day avg</span>
                  <span className="type-stat">{formatBodyWeight(avg.avgKg, units.weight)}</span>
                </p>
                <p className="min-w-0 text-right text-[13px] leading-[18px] text-muted-foreground">
                  Trend <span className="block font-medium text-foreground tabular-nums">{trend ? trendText(trend.kgPerWeek, units.weight) : "not enough data yet"}</span>
                </p>
              </div>
            )}
            <WeightChart entries={weighIns} today={today} targetKg={target} unit={units.weight} />
            <WeighInForm today={today} unit={units.weight} />
            <WeighInList entries={rows.slice(0, 30)} unit={units.weight} />
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-3" aria-labelledby="strength-h">
        <SectionHeader id="strength-h" title="Strength (estimated 1RM)" />
        <Card>
          <CardContent className="grid gap-4">
            <StrengthChart series={strengthSeries} unit={units.weight} />
            <p className="text-[13px] leading-[18px] text-muted-foreground">Estimated from your best set each workout (Epley formula; sets over 12 reps aren&apos;t counted).</p>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-3" aria-labelledby="balance-h">
        <SectionHeader id="balance-h" icon={Flame} title="Calorie balance" />
        <Card>
          <CardContent className="grid gap-4">
            {avgBalance !== null && energyPlan && (
              <div className="flex items-end justify-between gap-3">
                <p className="grid min-w-0 gap-1">
                  <span className="text-[13px] leading-[18px] text-muted-foreground">Avg</span>
                  <span className="type-stat">
                    {avgBalance > 0 ? "+" : avgBalance < 0 ? "−" : ""}
                    {Math.abs(avgBalance)} kcal/day
                  </span>
                </p>
                <p className="min-w-0 text-right text-[13px] leading-[18px] text-muted-foreground">
                  Plan <span className="block font-medium text-foreground tabular-nums">{plannedBalance(energyPlan)} kcal/day</span>
                </p>
              </div>
            )}
            {energyPlan ? (
              <BalanceChart days={balanceDays} planned={plannedBalance(energyPlan)} />
            ) : (
              <EmptyState icon={Flame} compact>
                Set up your plan to see your calorie balance.
              </EmptyState>
            )}
            <p className="text-[13px] leading-[18px] text-muted-foreground">
              Eaten − (BMR + activity). Days with Apple Health active energy use that; other days estimate everyday movement from your plan and add logged activities and gym sessions. Days without food logged are left blank.
            </p>
          </CardContent>
        </Card>
      </section>
    </>
  );
}
