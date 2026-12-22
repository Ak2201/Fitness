import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { EXERCISES } from "@/lib/training/library";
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
      <ExerciseBrowser />
    </div>
  );
}
