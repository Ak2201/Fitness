import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { EXERCISE_IMAGE_BUCKET, EXERCISE_IMAGE_URL_SECONDS } from "@/lib/exercises/images";
import { EXERCISES } from "@/lib/training/library";
import { customFromRow } from "@/lib/workouts/custom";
import { getAllCustomExercises } from "@/lib/workouts/queries";
import { ExerciseBrowser, type CustomDemoInfo } from "./ExerciseBrowser";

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
  const [rows, { data: demoRows }] = await Promise.all([
    getAllCustomExercises(supabase),
    supabase.from("exercises").select("slug, pattern, image_path").not("user_id", "is", null),
  ]);
  const custom = rows.map(customFromRow);
  return <ExerciseBrowser custom={custom} demos={await customDemos(supabase, demoRows ?? [])} />;
}

/** Phase 16: movement pattern and a 10-minute picture link for each custom exercise, for its demo thumbnail. */
async function customDemos(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  rows: readonly { slug: string; pattern: string | null; image_path: string | null }[],
): Promise<CustomDemoInfo> {
  const paths = rows.flatMap((r) => (r.image_path ? [r.image_path] : []));
  const signed = paths.length > 0 ? (await supabase.storage.from(EXERCISE_IMAGE_BUCKET).createSignedUrls(paths, EXERCISE_IMAGE_URL_SECONDS)).data : null;
  const urls = new Map((signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])));
  return Object.fromEntries(rows.map((r) => [r.slug, { pattern: r.pattern, imageUrl: r.image_path ? (urls.get(r.image_path) ?? null) : null }]));
}
