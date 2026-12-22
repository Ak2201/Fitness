import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { getUnits } from "@/lib/units/queries";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries";
import { pageGrid } from "../styles";
import { WorkoutSettingsForm } from "./WorkoutSettingsForm";

export const metadata: Metadata = { title: "Workout settings" };

export default function WorkoutSettingsPage() {
  return (
    <div className={pageGrid}>
      <PageHeader title="Workout settings" description="Rest timer, workout screen, your plates and bars, and warm-ups." back={{ href: "/more", label: "More" }} />
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <WorkoutSettingsContent />
      </Suspense>
    </div>
  );
}

async function WorkoutSettingsContent() {
  const { supabase, userId } = await requireUser();
  const [settings, units] = await Promise.all([getWorkoutSettings(supabase, userId), getUnits(supabase, userId)]);
  return <WorkoutSettingsForm initial={settings} unit={units.weight} />;
}
