import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarDays, CircleAlert, Dumbbell, Footprints, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { CardioPlanCard } from "@/components/training/CardioPlanCard";
import { DayTypeTargets } from "@/components/training/DayTypeTargets";
import { EquipmentPlanNoteForUser } from "@/components/training/EquipmentPlanNoteForUser";
import { GenerateScheduleForm } from "@/components/training/GenerateScheduleForm";
import { WeekList } from "@/components/training/WeekList";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatGrid, StatTile } from "@/components/ui/stat";
import { requireUser } from "@/lib/auth/session";
import { bodyWeightDelta, formatBodyWeight } from "@/lib/units";
import { getUnits } from "@/lib/units/queries";
import { DISCLAIMER } from "@/lib/config";
import { ACTIVITY_LABELS, CARDIO_LABELS, FOCUS_LABELS, GOAL_LABELS } from "@/lib/labels";
import {
  ACTIVITY_MULTIPLIERS,
  KCAL_PER_G,
  SAFETY_FLAG_MESSAGES,
  type ActivityLevel,
  type Goal,
  type SafetyFlag,
} from "@/lib/nutrition";
import { getProfile } from "@/lib/plans/queries";
import { focusChanges, isTrainingFocus, sessionMinutes, SPLIT_LABELS, toWeekDays, type Level, type SplitId } from "@/lib/training";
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
    { label: "Protein", g: plan.protein_g, kcal: plan.protein_g * KCAL_PER_G.protein, color: "bg-macro-protein" },
    { label: "Fat", g: plan.fat_g, kcal: plan.fat_g * KCAL_PER_G.fat, color: "bg-macro-fat" },
    { label: "Carbs", g: plan.carb_g, kcal: plan.carb_g * KCAL_PER_G.carbs, color: "bg-macro-carbs" },
  ];
  const macroKcal = macros.reduce((s, m) => s + m.kcal, 0) || 1;
  // Phase 19: training focus and what it does to sets × reps × rest (same level fallback as programInputFromPlan).
  const focus = isTrainingFocus(plan.training_focus) ? plan.training_focus : "muscle";
  const level: Level = (["beginner", "intermediate", "advanced"] as const).find((l) => l === profile?.experience_level) ?? "beginner";

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        title="Your plan"
        overline={
          <>
            {GOAL_LABELS[goal].label} · created {fmtDate(plan.created_at.slice(0, 10))}
          </>
        }
        actions={<Badge variant="outline">v{plan.version}</Badge>}
      />

      {/* Headline numbers */}
      <Card variant="hero" className="gap-4">
        <div className="grid gap-1">
          <p className="text-[13px] leading-[18px] text-muted-foreground">Daily calorie target</p>
          <p>
            <span className="type-hero">{fmt(plan.calorie_target)}</span> <span className="type-unit">kcal</span>
          </p>
        </div>
        <StatGrid cols={3}>
          {macros.map((m) => (
            <StatTile key={m.label} label={m.label} value={m.g} unit="g" />
          ))}
        </StatGrid>
        <div className="grid gap-2">
          <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
            {macros.map((m) => (
              <div key={m.label} className={m.color} style={{ width: `${(m.kcal / macroKcal) * 100}%` }} />
            ))}
          </div>
          <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">
            {macros.map((m) => `${m.label} ${Math.round((m.kcal / macroKcal) * 100)}%`).join(" · ")}
          </p>
        </div>
      </Card>

      {/* Safety flags: shown openly, never silently clamped */}
      {flags.map((f) => (
        <Alert key={f} variant={f === "BELOW_SAFE_MINIMUM" || f === "UNDER_18" ? "destructive" : "warning"}>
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
              <CalendarDays className="size-4 text-muted-foreground" aria-hidden /> Timeline
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="flex items-center justify-between gap-3 text-sm">
              <div className="min-w-0">
                <p className="text-[13px] leading-[18px] text-muted-foreground">Start</p>
                <p className="type-stat">{w(startW)}</p>
              </div>
              <ArrowRight className="size-5 shrink-0 text-subtle" aria-hidden />
              <div className="min-w-0 text-right">
                <p className="text-[13px] leading-[18px] text-muted-foreground">Target</p>
                <p className="type-stat">
                  {w(targetW)}
                  {plan.target_body_fat_pct !== null && (
                    <span className="type-unit ml-1">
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
          <div>
            <p>
              Focus: <span className="font-medium">{FOCUS_LABELS[focus].label}</span>
            </p>
            <p className="text-[13px] leading-[18px] text-muted-foreground">{focusChanges(focus, level)}</p>
          </div>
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
            <SectionHeader
              title="Weekly schedule"
              action={<p className="min-w-0 truncate text-sm text-muted-foreground">{SPLIT_LABELS[loaded.program.split as SplitId] ?? loaded.program.split}</p>}
            />
            <WeekList days={week} />
            {/* Phase 19: exercises that need equipment you don't have */}
            <EquipmentPlanNoteForUser slugs={loaded.sessions.flatMap((x) => x.exercises.map((e) => e.exercise_slug))} />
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
                <SectionHeader title="Training vs rest days" />
                <DayTypeTargets
                  training={{ calories: plan.training_day_calories, carbG: plan.training_day_carb_g }}
                  rest={{ calories: plan.rest_day_calories, carbG: plan.rest_day_carb_g }}
                  proteinG={plan.protein_g}
                  fatG={plan.fat_g}
                />
              </section>
            )}

          <section className="grid gap-3">
            <SectionHeader title="Cardio plan" />
            <CardioPlanCard plan={loaded.program.cardio_plan} />
          </section>
        </>
      ) : (
        <GenerateScheduleForm planId={plan.id} />
      )}

      <p className="text-center text-[13px] leading-[18px] text-muted-foreground">{DISCLAIMER}</p>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/dashboard" className={buttonVariants({ size: "lg" })}>
          Go to Today <ArrowRight aria-hidden />
        </Link>
        <Link href="/onboarding" className={buttonVariants({ variant: "outline", size: "lg" })}>
          <RefreshCw aria-hidden /> Update my plan
        </Link>
      </div>
    </div>
  );
}

function Step({ label, value, note, strong }: { label: string; value: string; note?: string; strong?: boolean }) {
  return (
    <li className={cn("flex items-start justify-between gap-4", strong && "border-t border-border/70 pt-3")}>
      <div className="min-w-0">
        <p className={cn("text-[15px] leading-5", strong ? "font-semibold" : "font-medium")}>{label}</p>
        {note && <p className="text-[13px] leading-[18px] text-muted-foreground">{note}</p>}
      </div>
      <p className={cn("shrink-0 text-[15px] leading-5 tabular-nums", strong ? "font-semibold" : "font-medium")}>{value}</p>
    </li>
  );
}
