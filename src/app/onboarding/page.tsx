import type { Metadata } from "next";
import { getUnits } from "@/lib/units/queries";
import { Suspense } from "react";
import Link from "next/link";
import { Dumbbell, X } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { TimeZoneCookie } from "@/components/TimeZoneCookie";
import { IconTile } from "@/components/ui/icon-tile";
import { requireUser } from "@/lib/auth/session";
import { getUserToday } from "@/lib/time/server";
import { APP_NAME } from "@/lib/config";
import { getLatestPlan, getLatestWeight, getProfile, getTrainingSchedule } from "@/lib/plans/queries";
import { isTrainingFocus } from "@/lib/training/focus";
import { OnboardingWizard } from "./OnboardingWizard";

export const metadata: Metadata = { title: "Set up your plan" };

const num = (v: number | string | null | undefined) => (v === null || v === undefined ? undefined : Number(v));

export default function OnboardingPage() {
  return (
    <main className="min-h-dvh bg-background">
      <Suspense
        fallback={
          <div className="mx-auto max-w-lg px-4 pt-20">
            <PageSkeleton hero={false} cards={4} />
          </div>
        }
      >
        <OnboardingContent />
      </Suspense>
    </main>
  );
}

async function OnboardingContent() {
  const { supabase, userId } = await requireUser();
  const [profile, plan, weight, today, schedule, units] = await Promise.all([
    getProfile(supabase, userId),
    getLatestPlan(supabase, userId),
    getLatestWeight(supabase, userId),
    getUserToday(),
    getTrainingSchedule(supabase),
    getUnits(supabase, userId),
  ]);

  // Prefill from what we already know (regenerating a plan shouldn't mean retyping everything).
  const initial = {
    displayName: profile?.display_name ?? undefined,
    dateOfBirth: profile?.date_of_birth ?? undefined,
    sex: (profile?.sex as "male" | "female" | null) ?? undefined,
    heightCm: num(profile?.height_cm),
    activityLevel: (profile?.activity_level as "sedentary" | "light" | "moderate" | "very_active" | null) ?? undefined,
    experienceLevel: (profile?.experience_level as "beginner" | "intermediate" | "advanced" | null) ?? undefined,
    weightKg: num(weight?.weight_kg),
    bodyFatPct: num(weight?.body_fat_pct),
    ...(plan && {
      trainingDays: plan.training_days,
      minutesPerSession: plan.minutes_per_session,
      cardioTypes: plan.cardio_types as never,
      ...(isTrainingFocus(plan.training_focus) && { trainingFocus: plan.training_focus }),
    }),
    ...(schedule && {
      gymDays: schedule.gymDays,
      trainingDays: schedule.gymDays.length,
      cardioDays: schedule.cardioDays,
    }),
  };

  return (
    <>
      <header className="flex min-h-14 items-center justify-between gap-3 border-b border-border/70 px-4">
        <span className="flex min-w-0 items-center gap-2 font-semibold">
          <IconTile solid>
            <Dumbbell />
          </IconTile>
          {APP_NAME}
        </span>
        {plan && (
          <Link
            href="/dashboard"
            className="-mr-2 inline-flex h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors duration-(--dur-fast) hover:text-foreground"
          >
            <X className="size-4" aria-hidden /> Cancel
          </Link>
        )}
      </header>
      <TimeZoneCookie />
      <OnboardingWizard initial={initial} today={today} unit={units.weight} />
    </>
  );
}
