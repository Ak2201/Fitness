import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { getLatestPlan, getTrainingSchedule } from "@/lib/plans/queries";
import type { CardioPlan, CardioType } from "@/lib/training";
import { getProgramForPlan } from "@/lib/training/queries";
import { CARDIO_TYPES } from "@/lib/validation/onboarding";
import { ScheduleForm } from "./ScheduleForm";

export const metadata: Metadata = { title: "Schedule" };

export default function SchedulePage() {
  return (
    <div className="grid gap-5">
      <Link href="/more" className="-mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> More
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Your training days</h1>
        <p className="mt-1 text-sm text-muted-foreground">When you can go to the gym, and which days you do each kind of cardio.</p>
      </div>
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <ScheduleContent />
      </Suspense>
    </div>
  );
}

const isCardio = (v: string): v is CardioType => (CARDIO_TYPES as readonly string[]).includes(v);

async function ScheduleContent() {
  const { supabase, userId } = await requireUser();
  const [schedule, plan] = await Promise.all([getTrainingSchedule(supabase), getLatestPlan(supabase, userId)]);
  const program = plan ? await getProgramForPlan(supabase, plan.id) : null;

  // No saved schedule yet: start from the current week (gym and cardio days as generated).
  const cardioTypes = (plan?.cardio_types ?? []).filter(isCardio);
  const fallbackGym = program ? [...new Set(program.sessions.map((s) => s.day_of_week))].sort((a, b) => a - b) : [1, 2, 4, 5];
  const fallbackCardio: Partial<Record<CardioType, number[]>> = {};
  for (const s of (program?.program.cardio_plan as CardioPlan | undefined)?.sessions ?? []) {
    if (!s.afterLifting && cardioTypes.includes(s.type)) (fallbackCardio[s.type] ??= []).push(s.dayOfWeek);
  }

  return (
    <ScheduleForm
      initial={{
        gymDays: schedule?.gymDays ?? fallbackGym,
        cardioTypes,
        cardioDays: schedule?.cardioDays ?? fallbackCardio,
      }}
    />
  );
}
