import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarDays, CircleAlert, Dumbbell, Footprints, RefreshCw } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { CardioPlanCard } from "@/components/training/CardioPlanCard";
import { DayTypeTargets } from "@/components/training/DayTypeTargets";
import { GenerateScheduleForm } from "@/components/training/GenerateScheduleForm";
import { WeekList } from "@/components/training/WeekList";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { bodyWeightDelta, formatBodyWeight } from "@/lib/units";
import { getUnits } from "@/lib/units/queries";
import { DISCLAIMER } from "@/lib/config";
import { ACTIVITY_LABELS, CARDIO_LABELS, GOAL_LABELS } from "@/lib/labels";
import {
  ACTIVITY_MULTIPLIERS,
  KCAL_PER_G,
  SAFETY_FLAG_MESSAGES,
  type ActivityLevel,
  type Goal,
  type SafetyFlag,
} from "@/lib/nutrition";
import { getProfile } from "@/lib/plans/queries";
import { sessionMinutes, SPLIT_LABELS, toWeekDays, type SplitId } from "@/lib/training";
import { getProgramForPlan } from "@/lib/training/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Your plan" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fmt = (n: number) => n.toLocaleString("en-US");
const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default function PlanPage({ params }: PageProps<"/plan/[planId]">) {
  return (
    <Suspense fallback={<PageSkeleton cards={4} />}>
      <PlanContent params={params} />
    </Suspense>
  );
}

async function PlanContent({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  if (!UUID.test(planId)) notFound();

  const { supabase, userId } = await requireUser();
  // RLS guarantees users can only read their own plans.
  const [{ data: plan }, profile, loaded] = await Promise.all([
    supabase.from("plans").select("*").eq("id", planId).maybeSingle(),
    getProfile(supabase, userId),
    getProgramForPlan(supabase, planId),
  ]);
  if (!plan) notFound();

  const week = loaded
    ? toWeekDays(
        loaded.sessions.map((s) => ({
          ...s,
          exerciseCount: s.exercises.length,
          minutes: sessionMinutes(s.exercises),
        })),
        loaded.program.cardio_plan,
      )
    : null;

  const goal = plan.goal as Goal;
  const activity = (profile?.activity_level ?? null) as ActivityLevel | null;
  const delta = plan.calorie_target - plan.tdee;
  const flags = plan.safety_flags as SafetyFlag[];
  const units = await getUnits(supabase, userId);
  const w = (kg: number) => formatBodyWeight(kg, units.weight);
  const rate = `${bodyWeightDelta(Number(plan.weekly_rate_kg), units.weight)} ${units.weight}/week`;
  const startW = Number(plan.start_weight_kg);
  const targetW = plan.target_weight_kg !== null ? Number(plan.target_weight_kg) : null;

  const macros = [
    { label: "Protein", g: plan.protein_g, kcal: plan.protein_g * KCAL_PER_G.protein, color: "bg-sky-500" },
    { label: "Fat", g: plan.fat_g, kcal: plan.fat_g * KCAL_PER_G.fat, color: "bg-amber-500" },
    { label: "Carbs", g: plan.carb_g, kcal: plan.carb_g * KCAL_PER_G.carbs, color: "bg-emerald-500" },
  ];
  const macroKcal = macros.reduce((s, m) => s + m.kcal, 0) || 1;

  return (
    <div className="grid gap-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">
            {GOAL_LABELS[goal].label} · created {fmtDate(plan.created_at.slice(0, 10))}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Your plan</h1>
        </div>
        <Badge variant="outline">v{plan.version}</Badge>
      </div>

      {/* Headline numbers */}
      <section className="rounded-2xl bg-primary px-5 py-5 text-primary-foreground">
        <p className="text-sm opacity-80">Daily calorie target</p>
        <p className="mt-1 text-4xl font-semibold tabular-nums">
          {fmt(plan.calorie_target)} <span className="text-lg font-normal opacity-80">kcal</span>
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {macros.map((m) => (
            <div key={m.label} className="rounded-xl bg-primary-foreground/10 px-3 py-2">
              <p className="text-xs opacity-80">{m.label}</p>
              <p className="text-lg font-semibold tabular-nums">{m.g} g</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-primary-foreground/20" aria-hidden>
          {macros.map((m) => (
            <div key={m.label} className={m.color} style={{ width: `${(m.kcal / macroKcal) * 100}%` }} />
          ))}
        </div>
        <p className="mt-2 text-xs opacity-80">
          {macros.map((m) => `${m.label} ${Math.round((m.kcal / macroKcal) * 100)}%`).join(" · ")}
        </p>
      </section>

      {/* Safety flags: shown openly, never silently clamped */}
      {flags.map((f) => (
        <Alert key={f} variant={f === "BELOW_SAFE_MINIMUM" || f === "UNDER_18" ? "destructive" : "default"}>
          <CircleAlert aria-hidden />
          <AlertTitle>{SAFETY_FLAG_MESSAGES[f].title}</AlertTitle>
          <AlertDescription>{SAFETY_FLAG_MESSAGES[f].body}</AlertDescription>
        </Alert>
      ))}

      {/* How we got here */}
      <Card>
        <CardHeader>
          <CardTitle>How we calculated it</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="grid gap-3 text-sm">
            <Step label="Resting burn (BMR)" value={`${fmt(plan.bmr)} kcal`} note="Mifflin-St Jeor: weight, height, age, sex" />
            <Step
              label="Daily burn (TDEE)"
              value={`${fmt(plan.tdee)} kcal`}
              note={
                activity
                  ? `BMR × ${ACTIVITY_MULTIPLIERS[activity]} (${ACTIVITY_LABELS[activity].label.toLowerCase()})`
                  : "BMR × activity multiplier"
              }
            />
            <Step
              label={delta < 0 ? "Deficit" : delta > 0 ? "Surplus" : "Adjustment"}
              value={`${delta > 0 ? "+" : delta < 0 ? "−" : "±"}${fmt(Math.abs(delta))} kcal`}
              note={
                goal === "maintain"
                  ? "Maintain: eat at your daily burn"
                  : `${Number(plan.weekly_rate_kg)} kg/week × 7,700 kcal/kg ÷ 7${units.weight === "lb" ? ` (${rate})` : ""}`
              }
            />
            <Step label="Your target" value={`${fmt(plan.calorie_target)} kcal`} strong />
          </ol>
        </CardContent>
      </Card>

      {/* Timeline */}
      {goal !== "maintain" && targetW !== null && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="size-4" aria-hidden /> Timeline
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="flex items-center justify-between text-sm">
              <div>
                <p className="text-muted-foreground">Start</p>
                <p className="text-lg font-semibold tabular-nums">{w(startW)}</p>
              </div>
              <ArrowRight className="size-5 text-muted-foreground" aria-hidden />
              <div className="text-right">
                <p className="text-muted-foreground">Target</p>
                <p className="text-lg font-semibold tabular-nums">
                  {w(targetW)}
                  {plan.target_body_fat_pct !== null && (
                    <span className="ml-1 text-sm font-normal text-muted-foreground">
                      ({Number(plan.target_body_fat_pct)}% BF)
                    </span>
                  )}
                </p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              At {rate} you&apos;d reach it around{" "}
              <span className="font-medium text-foreground">{plan.target_date ? fmtDate(plan.target_date) : "—"}</span>.
              Real progress isn&apos;t linear; weekly check-ins will adjust this.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Training preferences */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Dumbbell className="size-4" aria-hidden /> Training
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm">
          <p>
            <span className="font-medium">{plan.training_days} days</span> a week,{" "}
            <span className="font-medium">{plan.minutes_per_session} min</span> per session
          </p>
          <p className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
            <Footprints className="size-4" aria-hidden /> Cardio:
            {plan.cardio_types.length ? (
              plan.cardio_types.map((c) => (
                <Badge key={c} variant="secondary">
                  {CARDIO_LABELS[c as keyof typeof CARDIO_LABELS] ?? c}
                </Badge>
              ))
            ) : (
              <span>none selected</span>
            )}
          </p>
        </CardContent>
      </Card>

      {/* Weekly schedule (Phase 2) */}
      {loaded && week ? (
        <>
          <section className="grid gap-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold">Weekly schedule</h2>
              <p className="text-sm text-muted-foreground">
                {SPLIT_LABELS[loaded.program.split as SplitId] ?? loaded.program.split}
              </p>
            </div>
            <WeekList days={week} />
            <p className="text-sm text-muted-foreground">
              Add weight when you hit the top of the rep range on every set. Every {loaded.program.deload_every_weeks}th
              week is a lighter deload week.
            </p>
          </section>

          {plan.training_day_calories !== null &&
            plan.rest_day_calories !== null &&
            plan.training_day_carb_g !== null &&
            plan.rest_day_carb_g !== null && (
              <section className="grid gap-3">
                <h2 className="text-lg font-semibold">Training vs rest days</h2>
                <DayTypeTargets
                  training={{ calories: plan.training_day_calories, carbG: plan.training_day_carb_g }}
                  rest={{ calories: plan.rest_day_calories, carbG: plan.rest_day_carb_g }}
                  proteinG={plan.protein_g}
                  fatG={plan.fat_g}
                />
              </section>
            )}

          <section className="grid gap-3">
            <h2 className="text-lg font-semibold">Cardio plan</h2>
            <CardioPlanCard plan={loaded.program.cardio_plan} />
          </section>
        </>
      ) : (
        <GenerateScheduleForm planId={plan.id} />
      )}

      <p className="text-center text-sm text-muted-foreground">{DISCLAIMER}</p>

      <div className="grid gap-2 sm:grid-cols-2">
        <Link href="/dashboard" className={cn(buttonVariants(), "h-12")}>
          Go to Today <ArrowRight aria-hidden />
        </Link>
        <Link href="/onboarding" className={cn(buttonVariants({ variant: "outline" }), "h-12")}>
          <RefreshCw aria-hidden /> Update my plan
        </Link>
      </div>
    </div>
  );
}

function Step({ label, value, note, strong }: { label: string; value: string; note?: string; strong?: boolean }) {
  return (
    <li className={cn("flex items-start justify-between gap-4", strong && "border-t pt-3")}>
      <div>
        <p className={cn(strong ? "font-semibold" : "font-medium")}>{label}</p>
        {note && <p className="text-muted-foreground">{note}</p>}
      </div>
      <p className={cn("shrink-0 tabular-nums", strong ? "text-base font-semibold" : "font-medium")}>{value}</p>
    </li>
  );
}
