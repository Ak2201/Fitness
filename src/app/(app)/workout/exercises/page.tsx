import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { EXERCISES } from "@/lib/training/library";
import { customFromRow } from "@/lib/workouts/custom";
import { getAllCustomExercises } from "@/lib/workouts/queries";
import { ExerciseBrowser } from "./ExerciseBrowser";

export const metadata: Metadata = { title: "Exercise library" };

export default function ExercisesPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        title="Exercise library"
        back={{ href: "/workout", label: "Workout" }}
        description={`${EXERCISES.length} exercises with step-by-step instructions.`}
      />
      <Suspense fallback={<PageSkeleton variant="list" />}>
        <Browser />
      </Suspense>
    </div>
  );
}

async function Browser() {
  const { supabase } = await requireUser();
  const custom = (await getAllCustomExercises(supabase)).map(customFromRow);
  return <ExerciseBrowser custom={custom} />;
}
