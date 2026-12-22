import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { EXERCISES } from "@/lib/training/library";
import { getCustomExercises } from "@/lib/workouts/queries";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries";
import { pageGrid } from "../../styles";
import { AvoidExercises, type AvoidOption } from "./AvoidExercises";

export const metadata: Metadata = { title: "Exercises to avoid" };

export default function AvoidExercisesPage() {
  return (
    <div className={pageGrid}>
      <PageHeader
        title="Exercises to avoid"
        description="Left out of your plan and of suggested swaps. You can still add them yourself."
        back={{ href: "/more/workout-settings", label: "Workout settings" }}
      />
      <Suspense fallback={<PageSkeleton hero={false} cards={2} />}>
        <AvoidContent />
      </Suspense>
    </div>
  );
}

async function AvoidContent() {
  const { supabase, userId } = await requireUser();
  const [settings, custom] = await Promise.all([getWorkoutSettings(supabase, userId), getCustomExercises(supabase)]);
  const options: AvoidOption[] = [
    ...custom.map((c) => ({ slug: c.slug, name: c.name, primaryMuscle: c.primary_muscle, equipment: c.equipment, custom: true })),
    ...EXERCISES.map((e) => ({ slug: e.slug, name: e.name, primaryMuscle: e.primaryMuscle, equipment: e.equipment })),
  ];
  return <AvoidExercises options={options} initial={settings.avoidExercises} />;
}
