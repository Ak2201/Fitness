import type { Metadata } from "next";
import { Suspense } from "react";
import { Flame, Scale } from "lucide-react";
import { ComingSoon } from "@/components/ComingSoon";
import { PageSkeleton } from "@/components/PageSkeleton";
import { StrengthChart } from "@/components/progress/StrengthChart";
import { WeighInForm, WeighInList } from "@/components/progress/WeighInForm";
import { WeightChart } from "@/components/progress/WeightChart";
import { requireUser } from "@/lib/auth/session";
import { getLatestPlan } from "@/lib/plans/queries";
import { linearTrend, rollingAverage } from "@/lib/progress/weight";
import { getUserToday } from "@/lib/time/server";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import { getStrengthHistory } from "@/lib/workouts/queries";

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

function trendText(kgPerWeek: number): string {
  if (Math.abs(kgPerWeek) < 0.05) return "holding steady";
  return `${kgPerWeek > 0 ? "+" : "−"}${Math.abs(kgPerWeek).toFixed(2)} kg/week`;
}

async function ProgressContent() {
  const { supabase, userId } = await requireUser();
  const [today, plan, { data: metrics }, strength] = await Promise.all([
    getUserToday(),
    getLatestPlan(supabase, userId),
    supabase.from("body_metrics").select("id, measured_on, weight_kg, body_fat_pct").order("measured_on", { ascending: false }).limit(730),
    getStrengthHistory(supabase),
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

  const strengthSeries = [...strength]
    .map(([slug, points]) => ({ slug, name: EXERCISES_BY_SLUG.get(slug)?.name ?? slug, points }))
    .sort((a, b) => b.points.length - a.points.length || a.name.localeCompare(b.name));

  return (
    <>
      <section className="grid gap-4 rounded-xl border bg-card p-4" aria-labelledby="weight-h">
        <div className="flex items-start justify-between gap-3">
          <h2 id="weight-h" className="flex items-center gap-2 text-lg font-semibold">
            <Scale className="size-5 text-muted-foreground" aria-hidden /> Body weight
          </h2>
          {avg && (
            <p className="text-right text-sm text-muted-foreground">
              7-day avg <span className="font-semibold text-foreground tabular-nums">{avg.avgKg} kg</span>
              <br />
              Trend <span className="font-medium text-foreground">{trend ? trendText(trend.kgPerWeek) : "not enough data yet"}</span>
            </p>
          )}
        </div>
        <WeightChart entries={weighIns} today={today} targetKg={target} />
        <WeighInForm today={today} />
        <WeighInList entries={rows.slice(0, 30)} />
      </section>

      <section className="grid gap-4 rounded-xl border bg-card p-4" aria-labelledby="strength-h">
        <h2 id="strength-h" className="text-lg font-semibold">Strength (estimated 1RM)</h2>
        <StrengthChart series={strengthSeries} />
        <p className="text-xs text-muted-foreground">Estimated from your best set each workout (Epley formula; sets over 12 reps aren&apos;t counted).</p>
      </section>

      <ComingSoon icon={Flame} title="Calorie balance" phase={5} description="Intake − (BMR + activity + exercise) per day and week. Adaptive suggestions arrive in Phase 6." />
    </>
  );
}
