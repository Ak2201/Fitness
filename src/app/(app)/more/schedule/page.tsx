import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { getLatestPlan, getTrainingSchedule } from "@/lib/plans/queries";
import type { CardioPlan, CardioType } from "@/lib/training";
import { getProgramForPlan } from "@/lib/training/queries";
import { CARDIO_TYPES } from "@/lib/validation/onboarding";
import { pageGrid } from "../styles";
import { ScheduleForm } from "./ScheduleForm";

export const metadata: Metadata = { title: "Schedule" };

export default function SchedulePage() {
  return (
    <div className={pageGrid}>
      <PageHeader
        title="Your training days"
        description="When you can go to the gym, and which days you do each kind of cardio."
        back={{ href: "/more", label: "More" }}
      />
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
