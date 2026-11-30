import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, ChevronRight, CircleAlert, Scale, Utensils } from "lucide-react";
import { ComingSoon } from "@/components/ComingSoon";
import { PageSkeleton } from "@/components/PageSkeleton";
import { TodayOverview } from "@/components/today/TodayOverview";
import { TodayDate } from "@/components/today/TodayDate";
import { requireUser } from "@/lib/auth/session";
import { getLatestPlan, getLatestWeight, getProfile } from "@/lib/plans/queries";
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

  // Food logging arrives in Phase 3; until then intake is zero.
  const eaten = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

  return (
    <div className="grid gap-5">
      <header>
        <p className="text-sm text-muted-foreground">
          <TodayDate />
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">
          {profile?.display_name ? `Hi, ${profile.display_name}` : "Today"}
        </h1>
      </header>

      <TodayOverview
        base={{ calories: plan.calorie_target, proteinG: plan.protein_g, fatG: plan.fat_g, carbG: plan.carb_g }}
        dayTypes={dayTypes}
        week={week}
        eaten={eaten}
      />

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
        <div className="rounded-xl border bg-card px-4 py-3">
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Scale className="size-4" aria-hidden /> Latest weight
          </p>
          <p className="mt-0.5 font-medium tabular-nums">
            {weight ? `${Number(weight.weight_kg)} kg` : "—"}
            {plan.target_weight_kg !== null && plan.goal !== "maintain" && (
              <span className="font-normal text-muted-foreground"> → {Number(plan.target_weight_kg)} kg</span>
            )}
          </p>
        </div>
      </div>
      <ComingSoon
        icon={Utensils}
        title="Meals"
        phase={3}
        description="Breakfast, lunch, dinner and snacks with quick add. The ring and bars above fill up as you log food."
      />
      <ComingSoon
        icon={Activity}
        title="Activity"
        phase={5}
        description="Cardio such as badminton, plus Apple Health imports, counted as calories burned."
      />
    </div>
  );
}
