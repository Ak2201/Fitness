import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, ChevronRight, CircleAlert, Dumbbell, Scale, Utensils } from "lucide-react";
import { ComingSoon } from "@/components/ComingSoon";
import { PageSkeleton } from "@/components/PageSkeleton";
import { CalorieRing } from "@/components/today/CalorieRing";
import { MacroBar } from "@/components/today/MacroBar";
import { TodayDate } from "@/components/today/TodayDate";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { getLatestPlan, getLatestWeight, getProfile } from "@/lib/plans/queries";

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

      <Card>
        <CardContent className="grid items-center gap-6 sm:grid-cols-[auto_1fr]">
          <div className="grid justify-items-center gap-2">
            <CalorieRing eaten={eaten.kcal} target={plan.calorie_target} />
            <p className="text-sm tabular-nums text-muted-foreground">
              {eaten.kcal.toLocaleString("en-US")} / {plan.calorie_target.toLocaleString("en-US")} kcal eaten
            </p>
          </div>
          <div className="grid gap-4">
            <MacroBar label="Protein" value={eaten.protein} target={plan.protein_g} color="bg-sky-500" />
            <MacroBar label="Carbs" value={eaten.carbs} target={plan.carb_g} color="bg-emerald-500" />
            <MacroBar label="Fat" value={eaten.fat} target={plan.fat_g} color="bg-amber-500" />
          </div>
        </CardContent>
      </Card>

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
        icon={Dumbbell}
        title="Today's workout"
        phase={2}
        description="Which session is on today (for example Upper A, 7 exercises), with a Start button that pre-fills your sets."
      />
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
