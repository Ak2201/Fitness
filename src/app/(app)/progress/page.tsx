import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { CalendarCheck, Flame, Ruler, Scale } from "lucide-react";
import { AdjustmentCard } from "@/components/ai/AdjustmentCard";
import { BalanceChart } from "@/components/progress/BalanceChart";
import { PageSkeleton } from "@/components/PageSkeleton";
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
    <div className="grid gap-5">
      <h1 className="text-2xl font-semibold tracking-tight">Progress</h1>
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
      <nav className="grid grid-cols-2 gap-2" aria-label="More progress">
        <Link href="/progress/week" className="flex items-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm font-medium hover:bg-muted">
          <CalendarCheck className="size-4 text-muted-foreground" aria-hidden /> Weekly check-in
        </Link>
        <Link href="/progress/body" className="flex items-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm font-medium hover:bg-muted">
          <Ruler className="size-4 text-muted-foreground" aria-hidden /> Measurements &amp; photos
        </Link>
      </nav>
      <AchievementsLink />
      {goal && <GoalDateCard view={goal} showHistory unit={units.weight} />}
      <AdjustmentCard unit={units.weight} />
      <section className="grid gap-4 rounded-xl border bg-card p-4" aria-labelledby="weight-h">
        <div className="flex items-start justify-between gap-3">
          <h2 id="weight-h" className="flex items-center gap-2 text-lg font-semibold">
            <Scale className="size-5 text-muted-foreground" aria-hidden /> Body weight
          </h2>
          {avg && (
            <p className="text-right text-sm text-muted-foreground">
              7-day avg <span className="font-semibold text-foreground tabular-nums">{formatBodyWeight(avg.avgKg, units.weight)}</span>
              <br />
              Trend <span className="font-medium text-foreground">{trend ? trendText(trend.kgPerWeek, units.weight) : "not enough data yet"}</span>
            </p>
          )}
        </div>
        <WeightChart entries={weighIns} today={today} targetKg={target} unit={units.weight} />
        <WeighInForm today={today} unit={units.weight} />
        <WeighInList entries={rows.slice(0, 30)} unit={units.weight} />
      </section>

      <section className="grid gap-4 rounded-xl border bg-card p-4" aria-labelledby="strength-h">
        <h2 id="strength-h" className="text-lg font-semibold">Strength (estimated 1RM)</h2>
        <StrengthChart series={strengthSeries} unit={units.weight} />
        <p className="text-xs text-muted-foreground">Estimated from your best set each workout (Epley formula; sets over 12 reps aren&apos;t counted).</p>
      </section>

      <section className="grid gap-4 rounded-xl border bg-card p-4" aria-labelledby="balance-h">
        <div className="flex items-start justify-between gap-3">
          <h2 id="balance-h" className="flex items-center gap-2 text-lg font-semibold">
            <Flame className="size-5 text-muted-foreground" aria-hidden /> Calorie balance
          </h2>
          {avgBalance !== null && energyPlan && (
            <p className="text-right text-sm text-muted-foreground">
              Avg <span className="font-semibold text-foreground tabular-nums">{avgBalance > 0 ? "+" : avgBalance < 0 ? "−" : ""}{Math.abs(avgBalance)} kcal/day</span>
              <br />
              Plan {plannedBalance(energyPlan)} kcal/day
            </p>
          )}
        </div>
        {energyPlan ? (
          <BalanceChart days={balanceDays} planned={plannedBalance(energyPlan)} />
        ) : (
          <p className="text-sm text-muted-foreground">Set up your plan to see your calorie balance.</p>
        )}
        <p className="text-xs text-muted-foreground">
          Eaten − (BMR + activity). Days with Apple Health active energy use that; other days estimate everyday movement from your plan and add logged activities and gym sessions. Days without food logged are left blank.
        </p>
      </section>
    </>
  );
}
